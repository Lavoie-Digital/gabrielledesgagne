import "server-only";

import { noterEnvoi, reserverEnvoi, type Commande } from "@/lib/billetterie";
import { courrielConfigure, envoyerCourriel } from "@/lib/courriel";
import { CONFIG, argent } from "@/lib/donnees";
import { blocRecu } from "@/lib/recu-fiscal";

/**
 * Le courriel « Vos billets » envoyé dès que le paiement est confirmé.
 *
 * Renvoie :
 *   "envoye"         le courriel est parti
 *   "rien-a-faire"   déjà envoyé, envoi en cours ailleurs, ou commande non payée
 *   "non-configure"  SendGrid n’est pas encore branché
 * Lance une erreur si SendGrid refuse l’envoi (l’erreur est aussi notée
 * sur la commande, visible dans l’espace privé).
 */
export async function envoyerBillets(id: string, forcer = false): Promise<"envoye" | "rien-a-faire" | "non-configure"> {
  if (!courrielConfigure) return "non-configure";
  const commande = await reserverEnvoi(id, forcer);
  if (!commande) return "rien-a-faire";

  try {
    await envoyerCourriel({ a: commande.courriel, nom: commande.nom, ...courrielBillets(commande) });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await noterEnvoi(id, message).catch(() => {});
    throw e;
  }
  await noterEnvoi(id);
  return "envoye";
}

/* ----------------------------------------------------------------------
   Le contenu du courriel
   ---------------------------------------------------------------------- */

const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* « L101 à L108 » quand les numéros se suivent, sinon la liste complète */
function plageNumeros(numeros: string[]): string {
  if (numeros.length < 3) return numeros.join(", ");
  const decoupe = numeros.map((x) => x.match(/^(.*?)(\d+)$/));
  const suivent = decoupe.every(
    (m, i) => m && m[1] === decoupe[0]![1] && Number(m[2]) === Number(decoupe[0]![2]) + i,
  );
  return suivent ? `${numeros[0]} à ${numeros[numeros.length - 1]}` : numeros.join(", ");
}

/* « 1 table », « 2 tables », ou rien si la commande ne forme pas des tables complètes */
function tablesDe(n: number): string {
  const parTable = CONFIG.billet.placesParTable;
  if (!parTable || n < parTable || n % parTable !== 0) return "";
  const t = n / parTable;
  return `${t} ${t > 1 ? "tables" : "table"}`;
}

export function courrielBillets(c: Commande) {
  const { evenement, contact } = CONFIG;
  const n = c.qte;
  const prenom = c.prenom || (c.nom.trim().split(/\s+/)[0] ?? "");
  const plage = plageNumeros(c.numeros);
  const tables = tablesDe(n);
  const uneTable = tables === "1 table";
  const sujet = tables
    ? `${uneTable ? "Votre table" : `Vos ${tables}`} pour la soirée Pour Clément (${plage})`
    : `Vos ${n > 1 ? `${n} billets` : "billet"} pour la soirée Pour Clément (${plage})`;
  const merci =
    n > 1
      ? `Merci ! ${tables ? `${uneTable ? "Votre table est réservée" : `Vos ${tables} sont réservées`} et vos ${n} billets sont confirmés` : "Vos billets sont confirmés"}. À l’accueil, il suffit de donner le nom de la personne ayant passé la commande ainsi que votre numéro de billet.`
      : "Merci ! Votre billet est confirmé. À l’accueil, il suffit de donner votre nom ou votre numéro de billet.";
  const corporatif = c.typeAcheteur === "corporatif" && c.entreprise;
  const recu = c.recu
    ? blocRecu({
        montant: argent(c.montantRecu),
        precision: `${argent(CONFIG.billet.montantRecuParBillet)} par billet${c.donExtra > 0 ? " + votre don" : ""}`,
        nom: c.nom,
        entreprise: corporatif ? c.entreprise : "",
        poste: c.poste,
        adresse: c.adresse,
      })
    : null;

  const details: [string, string][] = [
    ...(n > 1
      ? ([
          ["Réservation", tables ? `${tables} de ${CONFIG.billet.placesParTable} (${n} billets)` : `${n} billets`],
          ["Numéros de billet", c.numeros.join(", ")],
        ] as [string, string][])
      : []),
    ["Date", evenement.date],
    ["Heure", evenement.heure],
    ["Lieu", evenement.lieu],
    ["Adresse", evenement.adresse],
    ["Tenue", evenement.tenue],
    ["Total payé", argent(c.total)],
    ...(c.donExtra > 0 ? ([["Dont don supplémentaire", argent(c.donExtra)]] as [string, string][]) : []),
  ];

  const texte = [
    `Bonjour${prenom ? ` ${prenom}` : ""},`,
    "",
    merci,
    "",
    ...(n > 1 ? [] : [`Numéro de billet : ${c.numeros[0] ?? ""}`, ""]),
    ...details.map(([k, v]) => `${k} : ${v}`),
    ...(recu ? ["", ...recu.texte] : []),
    "",
    `Une question ? Répondez simplement à ce courriel : votre message me parviendra directement. Vous pouvez aussi m’écrire à ${contact.courriel}.`,
    "",
    "Merci d’être là pour Clément, et pour toutes ces familles.",
    `${contact.nom}, maman de Clément`,
  ].join("\n");

  const lignes = details
    .map(
      ([k, v]) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #E7E1D7;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#69756E;font-weight:700;">${echapper(k)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #E7E1D7;text-align:right;font-weight:700;color:#2E3A34;">${echapper(v)}</td>
      </tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="fr-CA">
<body style="margin:0;padding:0;background:#F5EFE5;font-family:Georgia,'Times New Roman',serif;color:#2E3A34;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE5;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #E7E1D7;">
        <tr><td style="background:#3E4C45;color:#ffffff;text-align:center;padding:32px 24px;">
          <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#A3B5A8;font-weight:700;">Soirée-bénéfice Pour Clément</div>
          <div style="font-size:34px;line-height:1.25;margin:14px 0 10px;">${echapper(plage)}</div>
          <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#A3B5A8;font-weight:700;">${tables ? `${echapper(tables)} · ` : ""}${n} ${n > 1 ? "billets" : "billet"} · ${echapper(c.nom)}${corporatif ? ` · ${echapper(c.entreprise)}` : ""}</div>
        </td></tr>
        <tr><td style="padding:28px 28px 8px;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;">
          <p style="margin:0 0 14px;">Bonjour${prenom ? ` ${echapper(prenom)}` : ""},</p>
          <p style="margin:0 0 14px;">${echapper(merci)}</p>
        </td></tr>
        <tr><td style="padding:0 28px;font-family:Arial,sans-serif;font-size:14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lignes}</table>
        </td></tr>
        <tr><td style="padding:20px 28px 28px;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#4A4B45;">
          ${recu ? recu.html : ""}
          <p style="margin:0 0 14px;">Une question ? Répondez simplement à ce courriel : votre message me parviendra directement. Vous pouvez aussi m’écrire à <a href="mailto:${echapper(contact.courriel)}" style="color:#9E6547;">${echapper(contact.courriel)}</a>.</p>
          <p style="margin:0;font-family:Georgia,serif;font-style:italic;">Merci d’être là pour Clément, et pour toutes ces familles.<br>${echapper(contact.nom)}, maman de Clément</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { sujet, html, texte };
}

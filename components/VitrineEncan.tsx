"use client";

import ImageLot from "@/components/ImageLot";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CONFIG, argent, type Lot } from "@/lib/donnees";


/**
 * Les lots de l’encan, sur l’accueil.
 * Une rangée de lots qu’on fait défiler avec les flèches (ou du doigt sur
 * téléphone). La molette continue de faire descendre la page normalement :
 * on n’est jamais obligé de passer tous les lots pour continuer.
 */
export default function VitrineEncan({ lots }: { lots: Lot[] }) {
  const fenetre = useRef<HTMLDivElement>(null);
  const progres = useRef<HTMLElement>(null);
  const [auDebut, setAuDebut] = useState(true);
  const [aLaFin, setALaFin] = useState(false);

  // Les huit lots de plus grande valeur ouvrent la vitrine
  const vedettes = lots
    .map((lot, i) => ({ lot, i }))
    .sort((a, b) => b.lot.valeur - a.lot.valeur)
    .slice(0, 8);
  const valeurTotale = lots.reduce((s, l) => s + l.valeur, 0);
  const autres = lots.length - vedettes.length;

  // Position de la rangée : flèches actives ou non, barre de progression
  const mesurer = useCallback(() => {
    const f = fenetre.current;
    if (!f) return;
    const max = f.scrollWidth - f.clientWidth;
    setAuDebut(f.scrollLeft <= 4);
    setALaFin(f.scrollLeft >= max - 4);
    if (progres.current) progres.current.style.transform = `scaleX(${max > 0 ? f.scrollLeft / max : 1})`;
  }, []);

  useEffect(() => {
    const f = fenetre.current;
    if (!f) return;
    mesurer();
    f.addEventListener("scroll", mesurer, { passive: true });
    window.addEventListener("resize", mesurer);
    return () => {
      f.removeEventListener("scroll", mesurer);
      window.removeEventListener("resize", mesurer);
    };
  }, [mesurer, lots.length]);

  // Avance (ou recule) d’environ un écran de lots
  const defiler = (sens: 1 | -1) => {
    const f = fenetre.current;
    if (!f) return;
    const carte = f.querySelector<HTMLElement>(".vlot");
    const pas = carte ? carte.offsetWidth + parseFloat(getComputedStyle(carte.parentElement!).columnGap || "0") : 300;
    const parEcran = Math.max(1, Math.floor((f.clientWidth * 0.85) / pas));
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    f.scrollBy({ left: sens * pas * parEcran, behavior: reduit ? "auto" : "smooth" });
  };

  /* Tant qu’aucun lot n’est publié, on annonce l’encan et on invite à offrir un lot */
  if (!lots.length) {
    return (
      <section className="vitrine vitrine--attente" id="encan">
        <div className="wrap vitrine__annonce">
          <p className="surtitre">L’encan silencieux</p>
          <h2 data-lignes>
            Les lots seront dévoilés <em>très bientôt.</em>
          </h2>
          <p className="vitrine__texte" data-reveal>
            Escapades, tables gourmandes, œuvres d’ici : les entreprises qui offrent un lot sont
            en train de confirmer leur don. Votre entreprise aimerait en être ?
          </p>
          <div className="btn-row" data-reveal>
            <a
              className="btn btn--light"
              href={`mailto:${CONFIG.contact.courriel}?subject=Offrir%20un%20lot%20%C3%A0%20l%E2%80%99encan`}
            >
              Offrir un lot
            </a>
            <a className="btn btn--outline-light" href={CONFIG.liens.planCommandite} target="_blank" rel="noopener">
              Le plan de commandite
            </a>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="vitrine" id="encan">
      <div className="vitrine__epingle">
        <div className="wrap vitrine__tete">
          <div>
            <p className="surtitre">L’encan silencieux</p>
            <h2 data-lignes>
              {lots.length > 1 ? `${lots.length} lots` : "Des lots"} offerts par des gens d’ici. <em>À vous de miser.</em>
            </h2>
          </div>
          <p className="vitrine__total" data-reveal>
            <b>
              <span data-compte={valeurTotale}>{new Intl.NumberFormat("fr-CA").format(valeurTotale)}</span>
              &nbsp;$
            </b>
            <span>en prix</span>
          </p>
        </div>

        <div className="vitrine__defile">
          <div className="vitrine__fenetre" ref={fenetre}>
            <ol className="vitrine__piste">
              {vedettes.map(({ lot, i }) => (
                <li key={lot.id ?? i} className="vlot">
                  <Link href="/prix" className="vlot__lien">
                    <figure className="vlot__image">
                      {lot.image ? (
                        <ImageLot src={lot.image} alt="" cadrage={lot.cadrage} sizes="(max-width: 940px) 72vw, 340px" />
                      ) : (
                        <span className="vlot__sans-photo">{String(i + 1).padStart(2, "0")}</span>
                      )}
                    </figure>
                    <p className="vlot__meta">
                      <span>Lot {String(i + 1).padStart(2, "0")}</span>
                      <span>{lot.categorie}</span>
                    </p>
                    <h3 className="vlot__titre">{lot.titre}</h3>
                    <p className="vlot__prix">
                      Valeur {argent(lot.valeur)}
                      <span>Mise de départ {argent(lot.miseDepart)}</span>
                    </p>
                  </Link>
                </li>
              ))}
              <li className="vlot vlot--fin">
                <Link href="/prix" className="vlot__lien">
                  {autres > 0 ? (
                    <>
                      <span className="vlot__nombre">+{autres}</span>
                      <span className="vlot__suite">autres lots à découvrir</span>
                    </>
                  ) : (
                    <span className="vlot__suite">Tous les détails, lot par lot</span>
                  )}
                  <span className="lien-fleche lien-fleche--clair">
                    Voir tous les lots <span aria-hidden="true">→</span>
                  </span>
                </Link>
              </li>
            </ol>
          </div>
          <button
            type="button"
            className="vitrine__fleche vitrine__fleche--gauche"
            onClick={() => defiler(-1)}
            aria-label="Lots précédents"
            hidden={auDebut}
          >
            <span aria-hidden="true">←</span>
          </button>
          <button
            type="button"
            className="vitrine__fleche vitrine__fleche--droite"
            onClick={() => defiler(1)}
            aria-label="Lots suivants"
            hidden={aLaFin}
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="wrap vitrine__progres" aria-hidden="true">
          <i ref={progres} />
        </div>
      </div>
    </section>
  );
}

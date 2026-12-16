import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { dessinerCadran } from './cadran.js';
import { initialiserCompetences } from './competences.js';
import { initialiserEtudes, initialiserVideos } from './etudes.js';
import { initialiserFormulaire } from './formulaire.js';
import { attendreIntro } from './intro.js';
import { initialiserMenu } from './menu.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

const racine = document.documentElement;
const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Portrait étroit : textes sous l'image. Un téléphone en paysage garde les deux colonnes (mêmes seuils dans style.css).
const PORTRAIT = '(max-width: 56rem) and (min-height: 32.01rem)';
const ETROIT = matchMedia(PORTRAIT);
// Du dernier quartier (-2) à la pleine lune (4), en passant par la nouvelle lune (0)
const PREMIERE_PHASE = -2;
const etudes = [...document.querySelectorAll('.etude')];
let observatoire;
let lenis;

/* ---------- Jour / nuit ---------- */

const bascule = document.querySelector('#bascule');
const systemeJour = matchMedia('(prefers-color-scheme: light)');

function appliquerMode(jour) {
  racine.classList.toggle('jour', jour);
  racine.classList.toggle('nuit', !jour);
  bascule.textContent = jour ? 'Voir de nuit' : 'Voir de jour';
  observatoire?.changerMode(jour);
}

bascule.addEventListener('click', () => {
  const jour = !racine.classList.contains('jour');
  // Revenir au réglage de l'appareil efface le choix : le site recommence à le suivre.
  if (jour === systemeJour.matches) localStorage.removeItem('theme');
  else localStorage.setItem('theme', jour ? 'light' : 'dark');
  appliquerMode(jour);
});
systemeJour.addEventListener('change', () => {
  if (!localStorage.getItem('theme')) appliquerMode(systemeJour.matches);
});
appliquerMode(racine.classList.contains('jour'));

const defilement = { bloquer: () => lenis?.stop(), liberer: () => lenis?.start() };
initialiserMenu(defilement);
const ouvrirEtude = initialiserEtudes(defilement);
initialiserVideos();
initialiserFormulaire();
initialiserCompetences();
dessinerCadran(document.querySelector('.cadran__disque'));

/* ---------- Animation ---------- */

function webglDisponible() {
  try {
    // Sans carte graphique, le rendu 3D serait trop lent : la version statique prend le relais
    const contexte = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    contexte?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(contexte);
  } catch {
    return false;
  }
}

const intro = attendreIntro();
if (!mouvementReduit && webglDisponible()) animer();
else racine.classList.remove('anime');

async function animer() {
  lenis = new Lenis({ autoRaf: false, anchors: { duration: 2.8 } });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((temps) => lenis.raf(temps * 1000));
  gsap.ticker.lagSmoothing(0);

  const vol = orchestrerScroll();
  // Les polices d'Adobe arrivent après l'affichage et changent la hauteur des textes
  document.fonts.addEventListener('loadingdone', () => ScrollTrigger.refresh());
  Promise.all([intro, document.fonts.ready]).then(revelerNom);

  try {
    const { creerObservatoire } = await import('./observatoire.js');
    observatoire = await creerObservatoire(document.querySelector('#ciel'), vol);
    observatoire.changerMode(racine.classList.contains('jour'), true);
    gsap.ticker.add(dessiner);
    intro.then(observatoire.entrer);
    document.addEventListener('message-envoye', observatoire.salve);
    rendreAstresCliquables();
    surveillerPerte();
  } catch (erreur) {
    console.error('Scène 3D indisponible, version statique affichée', erreur);
    passerEnStatique();
  }
}

// Une étude de cas ouverte couvre tout l'écran : le ciel se met en pause derrière.
function dessiner(temps) {
  if (!etudes.some((etude) => etude.open)) observatoire.rendre(temps);
}

function passerEnStatique() {
  gsap.ticker.remove(dessiner);
  ScrollTrigger.getAll().forEach((t) => t.kill(true));
  racine.classList.remove('anime');
  racine.style.removeProperty('--voile');
  gsap.set('.fiche__contenu, .apropos__intro, .parcours__etape, .accueil__photo, .accueil__texte', { clearProps: 'all' });
  document.querySelector('#ciel').hidden = true;
}

// La carte graphique peut couper la 3D en cours de visite ; le navigateur la rétablit le plus souvent seul.
function surveillerPerte() {
  const ciel = document.querySelector('#ciel');
  let delai;
  ciel.addEventListener('webglcontextlost', () => { delai = setTimeout(passerEnStatique, 3000); });
  ciel.addEventListener('webglcontextrestored', () => clearTimeout(delai));
}

// Un clic dans le vide de la section Projets vise l'astre qui se trouve derrière.
function rendreAstresCliquables() {
  const voyage = document.querySelector('.voyage');
  const viser = ({ target, clientX, clientY }) =>
    (target.closest('.fiche__contenu, .ceinture, h2') ? null : observatoire.astreSous(clientX, clientY));
  voyage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') voyage.classList.toggle('survol-astre', Boolean(viser(e)));
  }, { passive: true });
  voyage.addEventListener('click', (e) => {
    const nom = viser(e);
    if (nom) ouvrirEtude(nom);
  });
}

function revelerNom() {
  SplitText.create('.accueil__nom', {
    type: 'chars',
    onSplit: ({ chars }) =>
      gsap.from(chars, {
        yPercent: 60,
        rotation: () => gsap.utils.random(-25, 25),
        autoAlpha: 0,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.045,
      }),
  });
  gsap.from('.accueil__intro, .accueil .boutons', { autoAlpha: 0, y: 20, duration: 0.9, delay: 0.7, stagger: 0.12 });
}

const ORDRE = ['traversee', 'approche', 'magimix', 'purse', 'nishikidori', 'moutet', 'eurotyre', 'plesio', 'axome', 'ceinture', 'competences', 'contact'];
const lueurs = gsap.utils.interpolate(['#a51a23', '#58c4ab', '#a8371f', '#3d6288', '#f0c22e', '#2a40c8', '#f0705f']);
// Étapes du vol devant le premier et le dernier projet
const PREMIER = 7;
const DERNIER = PREMIER + document.querySelectorAll('.fiche').length - 1;
let derniereEtape;

// Le fond prend la couleur du projet à l'écran.
function teinterFond(e) {
  if (e === derniereEtape) return;
  derniereEtape = e;
  const entree = gsap.utils.clamp(0, 1, (e - 6.2) / 0.7);
  const sortie = gsap.utils.clamp(0, 1, (e - DERNIER - 0.1) / 0.6);
  racine.style.setProperty('--lueur', lueurs(gsap.utils.clamp(0, 1, (e - PREMIER) / (DERNIER - PREMIER))));
  racine.style.setProperty('--voile', `${(entree - sortie) * 14}%`);
}

/*
 * Chaque section fait avancer sa propre part du vol ; la position de la caméra est leur somme.
 * Les animations ne se disputent donc jamais la même valeur, même quand un lien saute plusieurs sections.
 */
function orchestrerScroll() {
  const parts = { traversee: 0, approche: 0, ceinture: 0, competences: 0, contact: 0 };
  const defaults = { ease: 'none' };
  const scrub = 0.8;

  gsap.timeline({
    defaults,
    scrollTrigger: { trigger: '.accueil', start: 'top top', endTrigger: '.apropos', end: 'top 30%', scrub },
  })
    .to(parts, { traversee: 3.9, duration: 1, ease: 'sine.inOut' }, 0)
    .to('.accueil__photo', { yPercent: 30, scale: 1.35, autoAlpha: 0, duration: 0.32 }, 0)
    .to('.accueil__texte', { x: '-12vw', autoAlpha: 0, duration: 0.26 }, 0.02);

  const lune = orchestrerLune(scrub);

  gsap.to(parts, { approche: 0.5, ease: 'none', scrollTrigger: { trigger: '.voyage__titre', start: 'top bottom', end: 'top top', scrub } });

  gsap.utils.toArray('.fiche').forEach((fiche, i) => {
    const contenu = fiche.firstElementChild;
    const { projet } = fiche.dataset;
    parts[projet] = 0;
    gsap.to(parts, {
      [projet]: i === 0 ? 2.6 : 1,
      ease: 'sine.inOut',
      scrollTrigger: {
        trigger: fiche,
        start: () => (ETROIT.matches ? 'top 60%' : 'top 85%'),
        endTrigger: contenu,
        end: () => (ETROIT.matches ? 'bottom bottom' : 'center 58%'),
        scrub,
        invalidateOnRefresh: true,
      },
    });
    // Sur mobile, la fiche s'efface avant de passer sur l'astre.
    gsap.matchMedia().add(PORTRAIT, () => {
      gsap.fromTo(contenu, { opacity: 1 }, { opacity: 0, ease: 'none', scrollTrigger: { trigger: contenu, start: 'top 46%', end: 'top 26%', scrub: true } });
    });
  });

  gsap.to(parts, { ceinture: 1, ease: 'sine.inOut', scrollTrigger: { trigger: '.ceinture', start: 'top 85%', end: 'top top', scrub } });
  const roches = { presence: 1 };
  gsap.to(roches, { presence: 0, ease: 'none', scrollTrigger: { trigger: '.ceinture__liste', start: 'top 95%', end: 'top 45%', scrub } });

  for (const section of ['competences', 'contact']) {
    gsap.to(parts, { [section]: 1, ease: 'none', scrollTrigger: { trigger: `.${section}`, start: 'top bottom', end: 'top top', scrub } });
  }

  const etape = () => ORDRE.reduce((somme, part) => somme + parts[part], 0);
  gsap.ticker.add(() => teinterFond(etape()));
  return { lune, roches, etape };
}

/* Une étape du parcours = une phase : la lune attend pendant la lecture et avance entre deux étapes. */
function orchestrerLune(scrub) {
  const lune = { phase: PREMIERE_PHASE, element: document.querySelector('.cadran__lune') };
  const etapes = gsap.utils.toArray('.parcours__etape');
  gsap.set('.cadran__roue', { rotation: -45 * PREMIERE_PHASE, svgOrigin: '0 0' });

  gsap.matchMedia().add({ etroit: PORTRAIT, large: `not all and ${PORTRAIT}` }, ({ conditions }) => {
    const repere = conditions.etroit ? 'top 62%' : 'center center';
    const tl = gsap.timeline({
      defaults: { ease: 'sine.inOut', duration: 0.6 },
      scrollTrigger: { trigger: etapes[0], start: repere, endTrigger: etapes.at(-1), end: repere, scrub },
    });
    etapes.slice(1).forEach((_, i) => {
      tl.to(lune, { phase: PREMIERE_PHASE + i + 1 }, i + 0.2)
        .to('.cadran__roue', { rotation: -45 * (PREMIERE_PHASE + i + 1), svgOrigin: '0 0' }, '<');
    });
    tl.to({}, { duration: 0.2 });

    // Sur mobile, le cadran reste en haut : chaque texte s'efface avant de passer dessous.
    if (conditions.etroit) {
      const bas = () => document.querySelector('.cadran').offsetHeight + 88;
      [document.querySelector('.apropos__intro'), ...etapes].forEach((bloc) => {
        gsap.fromTo(bloc, { opacity: 1 }, {
          opacity: 0,
          ease: 'none',
          scrollTrigger: { trigger: bloc.firstElementChild, start: () => `top ${bas() + 20}`, end: () => `top ${bas() - 20}`, scrub: true, invalidateOnRefresh: true },
        });
      });
    }
  });
  return lune;
}

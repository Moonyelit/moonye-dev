import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { dessinerCadran } from './cadran.js';
import { initialiserFormulaire } from './formulaire.js';
import { initialiserMenu } from './menu.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

const racine = document.documentElement;
const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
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

initialiserMenu({ bloquer: () => lenis?.stop(), liberer: () => lenis?.start() });
initialiserFormulaire();
dessinerCadran(document.querySelector('.cadran__disque'));

/* ---------- Animation ---------- */

function webglDisponible() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

if (!mouvementReduit && webglDisponible()) animer();

async function animer() {
  racine.classList.add('anime');

  lenis = new Lenis({ autoRaf: false, anchors: { duration: 2.8 } });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((temps) => lenis.raf(temps * 1000));
  gsap.ticker.lagSmoothing(0);

  const vol = orchestrerScroll();
  document.fonts.ready.then(revelerNom);

  try {
    const { creerObservatoire } = await import('./observatoire.js');
    observatoire = await creerObservatoire(document.querySelector('#ciel'), vol);
    observatoire.changerMode(racine.classList.contains('jour'), true);
    gsap.ticker.add(observatoire.rendre);
  } catch (erreur) {
    console.error('Scène 3D indisponible, version statique affichée', erreur);
    ScrollTrigger.getAll().forEach((t) => t.kill(true));
    racine.classList.remove('anime');
    gsap.set('.voyage__titre, .fiche, .accueil__photo, .accueil__texte', { clearProps: 'all' });
  }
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

/*
 * Chaque section fait avancer sa propre part du vol ; la position de la caméra est leur somme.
 * Les animations ne se disputent donc jamais la même valeur, même quand un lien saute plusieurs sections.
 */
function orchestrerScroll() {
  const parts = { traversee: 0, approche: 0, magimix: 0, competences: 0, contact: 0 };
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

  gsap.timeline({
    defaults,
    scrollTrigger: { trigger: '.voyage', start: 'top bottom', end: 'bottom bottom', scrub },
  })
    .to(parts, { approche: 0.5, duration: 0.5 }, 0)
    .to(parts, { magimix: 2.6, duration: 0.38, ease: 'sine.inOut' }, 0.48)
    .fromTo('.voyage__titre', { autoAlpha: 0, scale: 0.85 }, { autoAlpha: 1, scale: 1, duration: 0.1 }, 0.3)
    .to('.voyage__titre', { autoAlpha: 0, scale: 1.3, duration: 0.1 }, 0.54)
    .fromTo(racine, { '--voile-entree': '0%' }, { '--voile-entree': '14%', duration: 0.25 }, 0.6)
    .fromTo('.fiche', { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 0.1, ease: 'power2.out' }, 0.8)
    .to({}, { duration: 0.1 }, 0.9);

  gsap.timeline({ defaults, scrollTrigger: { trigger: '.competences', start: 'top bottom', end: 'top top', scrub } })
    .to(parts, { competences: 1, duration: 1 }, 0)
    .fromTo(racine, { '--voile-sortie': '0%' }, { '--voile-sortie': '14%', duration: 0.6 }, 0);

  gsap.to(parts, {
    contact: 1,
    ease: 'none',
    scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'top top', scrub },
  });

  return { lune, etape: () => Math.min(parts.traversee + parts.approche + parts.magimix + parts.competences + parts.contact, 9) };
}

/* Une étape du parcours = une phase : la lune attend pendant la lecture et avance entre deux étapes. */
function orchestrerLune(scrub) {
  const lune = { phase: 0, element: document.querySelector('.cadran__lune') };
  const etapes = gsap.utils.toArray('.parcours__etape');

  gsap.matchMedia().add({ etroit: '(max-width: 56rem)', large: '(min-width: 56.01rem)' }, ({ conditions }) => {
    const repere = conditions.etroit ? 'top 62%' : 'center center';
    const tl = gsap.timeline({
      defaults: { ease: 'sine.inOut', duration: 0.6 },
      scrollTrigger: { trigger: etapes[0], start: repere, endTrigger: etapes.at(-1), end: repere, scrub },
    });
    etapes.slice(1).forEach((_, i) => {
      tl.to(lune, { phase: i + 1 }, i + 0.2)
        .to('.cadran__roue', { rotation: -45 * (i + 1), svgOrigin: '0 0' }, '<');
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

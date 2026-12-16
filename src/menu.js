const ETROIT = matchMedia('(max-width: 56rem)');

export function initialiserMenu({ bloquer, liberer }) {
  const bouton = document.querySelector('#menu-bouton');
  const menu = document.querySelector('#menu');
  const liens = [...menu.querySelectorAll('a')];
  const contenu = document.querySelectorAll('main, footer');

  function basculer(ouvert) {
    menu.classList.toggle('ouvert', ouvert);
    bouton.setAttribute('aria-expanded', ouvert);
    bouton.textContent = ouvert ? 'Fermer' : 'Menu';
    contenu.forEach((c) => { c.inert = ouvert; });
    if (ouvert) bloquer();
    else liberer();
  }

  bouton.addEventListener('click', () => basculer(!menu.classList.contains('ouvert')));
  // En capture : le défilement doit être libéré avant que Lenis ne traite le lien.
  liens.forEach((lien) => lien.addEventListener('click', () => {
    if (ETROIT.matches) basculer(false);
  }, true));
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.classList.contains('ouvert')) return;
    basculer(false);
    bouton.focus();
  });
  ETROIT.addEventListener('change', () => basculer(false));

  /* Lien de la section affichée au milieu de l'écran */
  const cibles = new Map([
    [document.querySelector('#apropos'), '#apropos'],
    [document.querySelector('.voyage'), '#projets'],
    [document.querySelector('#competences'), '#competences'],
    [document.querySelector('#contact'), '#contact'],
  ]);
  const observateur = new IntersectionObserver((entrees) => {
    entrees.forEach(({ target, isIntersecting }) => {
      const lien = liens.find((l) => l.hash === cibles.get(target));
      if (isIntersecting) lien.setAttribute('aria-current', 'true');
      else lien.removeAttribute('aria-current');
    });
  }, { rootMargin: '-50% 0px -50% 0px' });
  cibles.forEach((_, section) => observateur.observe(section));
}

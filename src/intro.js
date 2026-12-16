/*
 * Intro : une constellation dessine « Moonye ». Elle est animée en CSS, donc elle démarre sans attendre le JavaScript
 * et se termine seule au bout de 2 s. Ici, on permet de la passer et on signale le moment où la page se découvre.
 */
const racine = document.documentElement;

export function attendreIntro() {
  const intro = document.querySelector('#intro');
  const sortie = intro.getAnimations().find((a) => a.animationName === 'intro-sortie');
  const ranger = () => {
    intro.remove();
    racine.classList.remove('intro-en-cours');
  };
  if (!sortie) {
    ranger();
    return Promise.resolve();
  }

  const { delay } = sortie.effect.getTiming();
  sortie.finished.then(ranger);
  return new Promise((decouvrir) => {
    if (sortie.currentTime >= delay) decouvrir();
    intro.addEventListener('animationstart', ({ target }) => target === intro && decouvrir());
    const passer = ({ key }) => {
      if (['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(key)) return;
      if (sortie.currentTime < delay) sortie.currentTime = delay;
      decouvrir();
    };
    for (const geste of ['pointerdown', 'keydown', 'wheel']) {
      addEventListener(geste, passer, { passive: true, signal: AbortSignal.timeout(2500) });
    }
  });
}

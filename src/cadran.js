/*
 * Cadran des phases de la lune (À propos). Les huit phases sont gravées sur un anneau qui tourne
 * d'un huitième de tour par étape du parcours ; l'index fixe, en haut, désigne la phase en cours.
 * La lune du centre est dessinée par la scène 3D (observatoire.js).
 */
const PHASES = ['Nouvelle lune', 'Premier croissant', 'Premier quartier', 'Gibbeuse croissante', 'Pleine lune', 'Gibbeuse décroissante', 'Dernier quartier', 'Dernier croissant'];
const PAS = 360 / PHASES.length;

function pastille(i, r = 13) {
  const bord = `<circle r="${r}"/>`;
  if (i === 0) return bord;
  const cosinus = Math.cos((i * PAS * Math.PI) / 180);
  const croissante = i <= 4;
  const limbe = croissante ? 1 : 0;
  const terminateur = (cosinus > 0) === croissante ? 0 : 1;
  return `${bord}<path d="M0 ${-r}A${r} ${r} 0 0 ${limbe} 0 ${r}A${Math.abs(cosinus) * r} ${r} 0 0 ${terminateur} 0 ${-r}Z"/>`;
}

export function dessinerCadran(conteneur) {
  const graduations = Array.from({ length: 120 }, (_, i) =>
    `<path d="M0 -286V${i % 15 === 0 ? -268 : i % 5 === 0 ? -274 : -279}" transform="rotate(${i * 3})"/>`).join('');
  const phases = PHASES.map((nom, i) => `
    <g transform="rotate(${i * PAS})">
      <text><textPath href="#cadran-arc" startOffset="50%">${nom}</textPath></text>
      <g class="cadran__phase" transform="translate(0 -222)">${pastille(i)}</g>
    </g>`).join('');

  conteneur.insertAdjacentHTML('beforeend', `
    <svg class="cadran__anneau" viewBox="-300 -300 600 600" focusable="false">
      <defs><path id="cadran-arc" d="M-248 0A248 248 0 0 1 248 0"/></defs>
      <circle r="292"/><circle r="286"/><circle r="198"/>
      <g class="cadran__roue">${graduations}${phases}</g>
      <path class="cadran__index" d="M0 -262L-9 -299H9Z"/>
    </svg>`);
}

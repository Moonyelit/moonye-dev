/*
 * Constellation des compétences : chaque étoile se relie aux projets où elle a servi (`data-projets`).
 * Les étoiles et les astres sont de vrais boutons placés en CSS ; seuls les traits sont tracés ici, entre leurs centres.
 */
const SVG = 'http://www.w3.org/2000/svg';

export function initialiserCompetences() {
  const carte = document.querySelector('.constellation');
  const legende = document.querySelector('.constellation__legende');
  const etoiles = [...carte.querySelectorAll('.etoile')];
  const astres = [...carte.querySelectorAll('.astre')];
  const nom = (noeud) => noeud.textContent.trim();

  const dessin = document.createElementNS(SVG, 'svg');
  dessin.setAttribute('class', 'constellation__traits');
  dessin.setAttribute('aria-hidden', 'true');
  const tracer = (classe) => {
    const trait = document.createElementNS(SVG, 'path');
    trait.setAttribute('class', classe);
    trait.setAttribute('pathLength', '1');
    dessin.append(trait);
    return trait;
  };
  const familles = [...carte.querySelectorAll('.famille')].map((famille) =>
    ({ trait: tracer('trait-famille'), noeuds: [...famille.querySelectorAll('.etoile')] }));
  const liens = etoiles.flatMap((etoile) => etoile.dataset.projets.split(' ').filter(Boolean).map((cle) =>
    ({ trait: tracer('trait-lien'), etoile, astre: astres.find((a) => a.dataset.cle === cle) })));
  carte.prepend(dessin);

  function placer() {
    const cadre = carte.getBoundingClientRect();
    const centre = (noeud) => {
      const r = noeud.querySelector('svg').getBoundingClientRect();
      return [r.left + r.width / 2 - cadre.left, r.top + r.height / 2 - cadre.top];
    };
    familles.forEach(({ trait, noeuds }) => trait.setAttribute('d', `M${noeuds.map((n) => centre(n).join(' ')).join('L')}`));
    liens.forEach(({ trait, etoile, astre }) => {
      const [x1, y1] = centre(etoile);
      const [x2, y2] = centre(astre);
      const courbe = 0.1;
      trait.setAttribute('d', `M${x1} ${y1}Q${(x1 + x2) / 2 + (y2 - y1) * courbe} ${(y1 + y2) / 2 - (x2 - x1) * courbe} ${x2} ${y2}`);
    });
  }

  function choisir(noeud) {
    const allumes = liens.filter((l) => l.etoile === noeud || l.astre === noeud);
    liens.forEach((l) => l.trait.classList.toggle('allume', allumes.includes(l)));
    const voisins = allumes.map((l) => (l.etoile === noeud ? l.astre : l.etoile));
    [...etoiles, ...astres].forEach((n) => n.classList.toggle('allume', n === noeud || voisins.includes(n)));
    etoiles.forEach((n) => n.setAttribute('aria-pressed', n === noeud));
    legende.textContent = voisins.length
      ? `${nom(noeud)} : ${voisins.map(nom).join(', ')}`
      : `${nom(noeud)} : parmi mes outils de design`;
  }

  [...etoiles, ...astres].forEach((noeud) => {
    for (const geste of ['pointerenter', 'focus', 'click']) noeud.addEventListener(geste, () => choisir(noeud));
  });
  choisir(etoiles[0]);

  new ResizeObserver(placer).observe(carte);
  document.fonts.ready.then(placer);
  new IntersectionObserver(([{ isIntersecting }], observateur) => {
    if (!isIntersecting) return;
    observateur.disconnect();
    placer();
    carte.classList.add('revelee');
  }, { threshold: 0.25 }).observe(carte);
}

/*
 * Scène 3D de l'observatoire : sphère armillaire, carte du ciel, constellation des projets.
 * Tout est construit en code et rendu comme une gravure : l'ombre est faite de hachures d'encre.
 * La caméra suit une courbe dont `vol.etape()` donne la position : chaque nombre entier est un point de passage
 * (0 = accueil, 4 = constellation, 7 à DERNIER = les projets, puis ceinture d'astéroïdes, compétences et contact).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import gsap from 'gsap';
import carteDuCiel from './images/carte-du-ciel.webp';

// Les couleurs de la charte sortent telles quelles, sans conversion linéaire.
THREE.ColorManagement.enabled = false;

const C = { encre: '#292420', terre: '#574b43', papier: '#fbf1e1', sable: '#f0d09a', or: '#e09b2b' };
const ETROIT = matchMedia('(max-width: 56rem) and (min-height: 32.01rem)');
const PETIT = matchMedia('(max-width: 56rem)');
// Rend la main au navigateur entre deux morceaux de la scène, pour que la page reste fluide pendant sa construction
const souffler = () => new Promise((suite) => { setTimeout(suite); });
const TAU = Math.PI * 2;

// `vue` : direction depuis laquelle la caméra regarde l'astre. Teintes relevées sur le site de chaque marque, un peu rabattues pour rester dans l'encre et le papier.
const CEINTURE = new THREE.Vector3(2, -9, -100);
const ASTRES = {
  magimix: { position: new THREE.Vector3(9, 2.5, -30), rayon: 2.9, teinte: '#b3222a', vue: [-1.5, 1.6, 14.5] },
  purse: { position: new THREE.Vector3(21, 7, -47), rayon: 1.7, teinte: '#58c4ab', vue: [-1.5, 1.2, 9] },
  nishikidori: { position: new THREE.Vector3(4, 11, -60), rayon: 1.5, teinte: C.papier, anneau: '#b8402c', vue: [2.5, 1.4, 8] },
  moutet: { position: new THREE.Vector3(-13, 5, -54), rayon: 1.6, teinte: '#3d6288', vue: [3, 1, 8] },
  eurotyre: { position: new THREE.Vector3(-32, -5, -66), rayon: 1.8, teinte: '#f0c22e', vue: [3, 1.2, 9] },
  plesio: { position: new THREE.Vector3(-21, -15, -82), rayon: 1.7, teinte: '#2a40c8', vue: [2, 1.4, 8.5] },
  // Le soleil : au centre de la ceinture d'astéroïdes
  axome: { position: CEINTURE, rayon: 3.1, teinte: '#f0705f', vue: [-1.2, 1.6, 9] },
};
const DERNIER = 6 + Object.keys(ASTRES).length;
const DERNIERE_ETAPE = DERNIER + 3;

/* ---------- Matière gravée ---------- */

const uTrait = { value: new THREE.Color(C.sable) };
// 1 quand les astres sont affichés, 0 derrière les sections de texte, où le ciel se fait plus discret
const uPresence = { value: 1 };

function matiereGravee({ clair, encre = C.encre, hachures = 26, graduations = 0, relief = 0, teinte = false, lune = false }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: lune ? { LUNE: 1 } : {},
    userData: { couleurFixe: teinte || clair === C.or },
    uniforms: {
      uTeinte: { value: teinte ? 1 : 0 },
      uClair: { value: new THREE.Color(clair) },
      uEncre: { value: new THREE.Color(encre) },
      uHachures: { value: hachures },
      uGraduations: { value: graduations },
      uRelief: { value: relief },
      uSoleil: { value: new THREE.Vector3(0, 0, 1) },
    },
    vertexShader: /* glsl */ `
      attribute float aBande;
      varying vec3 vObjet;
      varying vec3 vNormale;
      varying vec3 vVue;
      varying float vBande;
      void main() {
        vObjet = position;
        vBande = aBande;
        vec3 direction = normal;
        vec4 point = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          direction = mat3(instanceMatrix) * direction;
          point = instanceMatrix * point;
        #endif
        vNormale = normalMatrix * direction;
        vec4 vue = modelViewMatrix * point;
        vVue = vue.xyz;
        gl_Position = projectionMatrix * vue;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uClair, uEncre;
      uniform float uHachures, uGraduations, uRelief, uTeinte;
      uniform vec3 uSoleil;
      varying vec3 vObjet, vNormale, vVue;
      varying float vBande;

      float alea(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float bruit(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(alea(i), alea(i + vec3(1,0,0)), f.x), mix(alea(i + vec3(0,1,0)), alea(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(alea(i + vec3(0,0,1)), alea(i + vec3(1,0,1)), f.x), mix(alea(i + vec3(0,1,1)), alea(i + vec3(1,1,1)), f.x), f.y),
          f.z);
      }
      float nuages(vec3 p) { return bruit(p) * .55 + bruit(p * 2.1) * .3 + bruit(p * 4.3) * .15; }

      // Trait parallèle dont l'épaisseur suit l'ombre ; au loin, il fond en un gris moyen.
      float hachure(float coord, float epaisseur) {
        float flou = fwidth(coord);
        float d = abs(fract(coord) - .5) * 2.0;
        float trait = 1.0 - smoothstep(epaisseur - flou * 2.0, epaisseur + flou * 2.0, d);
        return mix(trait, epaisseur, smoothstep(.25, .6, flou));
      }

      // Cratères : chaque cellule en porte un, sa cuvette et son rebord inclinent la surface
      vec3 crateres(vec3 p, float force) {
        vec3 cellule = floor(p), pente = vec3(0.0);
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 c = cellule + vec3(x, y, z);
          vec3 centre = c + .5 + (vec3(alea(c), alea(c + 7.3), alea(c + 13.7)) - .5) * .7;
          float rayon = .18 + .3 * alea(c + 21.1);
          vec3 ecart = p - centre;
          float d = length(ecart) / rayon;
          float profil = smoothstep(0.0, .9, d) * (1.0 - smoothstep(.9, 1.0, d)) - .5 * smoothstep(.95, 1.05, d) * (1.0 - smoothstep(1.05, 1.5, d));
          pente += ecart / (d * rayon + .001) * profil;
        }
        return pente * force;
      }

      void main() {
        vec3 n = normalize(vNormale) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 versOeil = normalize(-vVue);
        float lumiere = dot(n, normalize(vec3(-.55, .6, .62))) * .5 + .5;
        float ombre = 1.0 - smoothstep(.12, .95, lumiere);
        float taches = uRelief > 0.0 ? nuages(vObjet * uRelief) : .5;
        #ifdef LUNE
          versOeil = vec3(0.0, 0.0, 1.0);
          vec3 sol = normalize(n - crateres(vObjet * 3.2, .5) - crateres(vObjet * 7.5 + 4.0, .35));
          lumiere = dot(sol, uSoleil);
          ombre = 1.0 - smoothstep(-.08, .5, lumiere) * smoothstep(-.12, .08, dot(n, uSoleil));
        #endif
        if (uRelief > 0.0) ombre += smoothstep(.5, .72, taches) * .42 - smoothstep(.5, .28, taches) * .12;

        vec3 h = vObjet * uHachures;
        float onde = (taches - .5) * 3.0;
        float encre = hachure(h.y + h.x * .25 + onde, clamp(ombre * .95, 0.0, .92));
        encre = max(encre, hachure(h.x * .8 - h.y * .7 + h.z * .4, clamp((ombre - .55) * 1.5, 0.0, .8)));

        if (uGraduations > 0.0) {
          float angle = atan(vObjet.z, vObjet.x) / ${TAU.toFixed(6)} * uGraduations;
          float flou = fwidth(angle);
          float pres = abs(fract(angle + .5) - .5);
          float dizaine = step(abs(mod(floor(angle + .5), 10.0)), .5);
          float hauteur = mix(.28, .6, dizaine);
          float trait = (1.0 - smoothstep(.06, .06 + flou * 1.5, pres)) * step(1.0 - hauteur, vBande);
          encre = max(encre, trait * (1.0 - smoothstep(.3, .9, flou)));
          encre = max(encre, 1.0 - smoothstep(.03, .05, min(vBande, 1.0 - vBande)));
        }

        // Contour à l'encre des astres
        if (uRelief > 0.0) encre = max(encre, 1.0 - smoothstep(.12, .2, dot(n, versOeil)));

        // Astre coloré : la lumière est gravée en traits de papier dans l'aplat, comme une estampe en deux passages
        vec3 papier = vec3(.984, .945, .882);
        float gouge = hachure(h.y + h.x * .25 + onde + .5, clamp((lumiere - .5) * 1.7 - (taches - .5) * .9, 0.0, .82));
        float eclat = mix(smoothstep(.82, 1.0, lumiere) * .7, gouge, uTeinte);
        vec3 teinte = mix(uClair, papier, eclat);
        gl_FragColor = vec4(mix(teinte, uEncre, clamp(encre, 0.0, 1.0)), 1.0);
      }`,
  });
}

/* ---------- Sphère armillaire ---------- */

function avecBande(geometrie, valeur) {
  const { position } = geometrie.attributes;
  const bande = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) bande[i] = valeur(position.getX(i), position.getY(i), position.getZ(i));
  geometrie.setAttribute('aBande', new THREE.BufferAttribute(bande, 1));
  geometrie.deleteAttribute('uv');
  return geometrie;
}

// Anneau plein à section rectangulaire, d'axe Y.
function anneau(interieur, exterieur, hauteur) {
  const largeur = (x, y, z) => (Math.hypot(x, z) - interieur) / (exterieur - interieur);
  const hauteurRelative = (x, y) => y / hauteur + 0.5;
  const face = (sens) => {
    const g = new THREE.RingGeometry(interieur, exterieur, 160, 1);
    g.rotateX(-sens * Math.PI / 2);
    g.translate(0, sens * hauteur / 2, 0);
    return avecBande(g, largeur);
  };
  const paroi = (rayon, sens) => {
    const g = new THREE.CylinderGeometry(rayon, rayon, hauteur, 160, 1, true);
    if (sens < 0) {
      g.scale(-1, 1, 1);
      g.computeVertexNormals();
    }
    return avecBande(g, hauteurRelative);
  };
  return mergeGeometries([face(1), face(-1), paroi(exterieur, 1), paroi(interieur, -1)]);
}

function ajouter(parent, geometrie, matiere) {
  if (!geometrie.attributes.aBande) avecBande(geometrie, () => 0.5);
  const maille = new THREE.Mesh(geometrie, matiere);
  parent.add(maille);
  return maille;
}

function bandeZodiaque(rayon, hauteur) {
  const toile = document.createElement('canvas');
  toile.width = 4096;
  toile.height = 96;
  const ctx = toile.getContext('2d');
  const signes = ['ARIES', 'TAURUS', 'GEMINI', 'CANCER', 'LEO', 'VIRGO', 'LIBRA', 'SCORPIO', 'SAGITTARIUS', 'CAPRICORNUS', 'AQUARIUS', 'PISCES'];
  ctx.fillStyle = '#fff';
  ctx.font = '54px Regards, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '10px';
  signes.forEach((signe, i) => ctx.fillText(signe, (i + 0.5) * (4096 / 12), 46));
  const texture = new THREE.CanvasTexture(toile);
  texture.anisotropy = 8;
  return new THREE.Mesh(
    new THREE.CylinderGeometry(rayon, rayon, hauteur, 160, 1, true),
    new THREE.MeshBasicMaterial({ color: C.encre, alphaMap: texture, transparent: true, depthWrite: false }),
  );
}

function creerArmillaire() {
  const groupe = new THREE.Group();
  const or = matiereGravee({ clair: C.sable, hachures: 22 });
  const orGradue = matiereGravee({ clair: C.sable, hachures: 22, graduations: 180 });
  const orSombre = matiereGravee({ clair: C.or, hachures: 24 });

  const horizon = ajouter(groupe, anneau(2.42, 2.86, 0.09), orGradue);
  const meridien = ajouter(groupe, anneau(2.2, 2.4, 0.1), orGradue);
  meridien.rotation.x = Math.PI / 2;

  // Cage céleste : tourne autour de l'axe du monde
  const cage = new THREE.Group();
  const inclinaison = new THREE.Group();
  inclinaison.rotation.z = -0.41;
  inclinaison.add(cage);
  groupe.add(inclinaison);

  const R = 2.1;
  const parallele = (latitude, epaisseur) => {
    const r = Math.cos(latitude) * R;
    const m = ajouter(cage, anneau(r - 0.07, r, epaisseur), or);
    m.position.y = Math.sin(latitude) * R;
    return m;
  };
  const anneaux = [parallele(0, 0.16), parallele(0.41, 0.07), parallele(-0.41, 0.07), parallele(1.16, 0.07), parallele(-1.16, 0.07)];
  for (const angle of [0, Math.PI / 2]) {
    const colure = ajouter(cage, anneau(R - 0.06, R, 0.09), or);
    colure.rotation.set(Math.PI / 2, 0, angle);
    anneaux.push(colure);
  }

  const ecliptique = new THREE.Group();
  ajouter(ecliptique, anneau(R - 0.1, R - 0.02, 0.34), orGradue);
  ecliptique.add(bandeZodiaque(R - 0.012, 0.24));
  ecliptique.rotation.x = 0.41;
  cage.add(ecliptique);
  anneaux.push(ecliptique);

  ajouter(cage, new THREE.CylinderGeometry(0.025, 0.025, 5.3, 12), orSombre);
  for (const sens of [1, -1]) {
    const pointe = ajouter(cage, new THREE.ConeGeometry(0.09, 0.32, 16), orSombre);
    pointe.position.y = sens * 2.75;
    if (sens < 0) pointe.rotation.x = Math.PI;
  }
  ajouter(cage, new THREE.SphereGeometry(0.42, 64, 48), matiereGravee({ clair: C.papier, hachures: 60, relief: 5 }));

  return { groupe, cage, anneaux: [horizon, meridien, ...anneaux] };
}

/* ---------- Astres et constellation ---------- */

function creerAstre({ position, rayon, teinte, anneau: couleurAnneau }, graine) {
  const groupe = new THREE.Group();
  groupe.position.copy(position);
  const boule = ajouter(groupe, new THREE.SphereGeometry(rayon, 96, 64), matiereGravee({ clair: teinte, hachures: 15 / rayon * 2, relief: 3.2 / rayon, teinte: true }));
  boule.rotation.y = graine;
  if (couleurAnneau) {
    const disque = ajouter(groupe, anneau(rayon * 1.4, rayon * 1.7, 0.04), matiereGravee({ clair: couleurAnneau, hachures: 14, teinte: true }));
    disque.rotation.set(0.35, 0, 0.35);
  }
  return { groupe, boule };
}

function creerMagimix() {
  const astre = creerAstre(ASTRES.magimix, 1.2);
  const { rayon } = ASTRES.magimix;
  const disque = new THREE.Group();
  ajouter(disque, anneau(rayon * 1.42, rayon * 1.75, 0.05), matiereGravee({ clair: C.sable, hachures: 12, graduations: 120 }));
  ajouter(disque, anneau(rayon * 1.82, rayon * 1.88, 0.04), matiereGravee({ clair: ASTRES.magimix.teinte, hachures: 12, teinte: true }));
  disque.rotation.set(0.32, 0, -0.3);
  astre.groupe.add(disque);

  const lunes = new THREE.Group();
  [[1.22, 0.24, 0.6], [1.3, 0.14, 3.6]].forEach(([distance, r, angle]) => {
    const lune = ajouter(lunes, new THREE.SphereGeometry(r, 40, 28), matiereGravee({ clair: C.papier, hachures: 40, relief: 5 }));
    lune.position.set(Math.cos(angle) * rayon * distance, 0.3, Math.sin(angle) * rayon * distance);
  });
  lunes.rotation.z = 0.2;
  astre.groupe.add(lunes);
  return { ...astre, disque, lunes };
}

// Soleil d'Axome : une couronne de rayons droits et ondulés, comme sur les cartes anciennes, toujours face à la caméra
function creerSoleil() {
  const astre = creerAstre(ASTRES.axome, 0.6);
  const { rayon } = ASTRES.axome;
  const rayons = Array.from({ length: 24 }, (_, i) => {
    const ondule = i % 2;
    const [base, pointe, demi] = ondule ? [1.14, 1.72, 0.085] : [1.14, 1.95, 0.1];
    const bord = (sens) => Array.from({ length: 13 }, (__, k) => {
      const t = k / 12;
      const vague = ondule ? Math.sin(t * TAU * 1.25) * 0.05 * (0.4 + t) : 0;
      return new THREE.Vector2((sens * demi * (1 - t) + vague) * rayon, (base + (pointe - base) * t) * rayon);
    });
    const geometrie = new THREE.ShapeGeometry(new THREE.Shape([...bord(-1), ...bord(1).reverse()]));
    geometrie.rotateZ((i / 24) * TAU);
    return avecBande(geometrie, () => 0.5);
  });
  const couronne = ajouter(astre.groupe, mergeGeometries(rayons), matiereGravee({ clair: C.or, hachures: 10 }));
  return { ...astre, couronne };
}

// Ceinture d'astéroïdes : un seul caillou irrégulier, répété avec des tailles et des rotations différentes
function creerCeinture(nombre) {
  const caillou = new THREE.IcosahedronGeometry(1, 4);
  const { position } = caillou.attributes;
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const bosse = 1 + 0.16 * Math.sin(p.x * 3.1 + 1) * Math.cos(p.y * 2.7) + 0.1 * Math.sin(p.z * 5.3 + p.x * 4.1) - 0.12 * Math.max(0, p.y * p.x * 3);
    position.setXYZ(i, p.x * bosse * 1.25, p.y * bosse * 0.85, p.z * bosse);
  }
  caillou.computeVertexNormals();
  avecBande(caillou, () => 0.5);
  const roches = new THREE.InstancedMesh(caillou, matiereGravee({ clair: C.sable, hachures: 9, relief: 2.6 }), nombre);
  const gabarit = new THREE.Object3D();
  const hasard = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < nombre; i++) {
    const angle = hasard(0, TAU);
    const distance = 15 + hasard(-1, 1) * hasard(0, 4);
    gabarit.position.set(Math.cos(angle) * distance, hasard(-0.9, 0.9), Math.sin(angle) * distance);
    gabarit.rotation.set(hasard(0, TAU), hasard(0, TAU), hasard(0, TAU));
    gabarit.scale.setScalar(Math.random() < 0.15 ? hasard(0.7, 1.3) : hasard(0.12, 0.5));
    gabarit.updateMatrix();
    roches.setMatrixAt(i, gabarit.matrix);
  }
  roches.frustumCulled = false;
  const groupe = new THREE.Group();
  groupe.position.copy(CEINTURE);
  groupe.rotation.set(0.1, 0, -0.16);
  groupe.add(roches);
  return { groupe, roches };
}

// Lune du cadran : rendue à part, en pixels, pour se caler exactement au centre de l'élément HTML.
function creerLuneDuCadran() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -2000, 2000);
  const maille = ajouter(scene, new THREE.SphereGeometry(1, 128, 96), matiereGravee({ clair: C.papier, hachures: 34, relief: 2.2, lune: true }));
  return {
    scene,
    rendre(rendu, { element, phase }, largeur, hauteur) {
      const cadre = element.getBoundingClientRect();
      if (cadre.bottom < 0 || cadre.top > hauteur) return;
      camera.left = -largeur / 2;
      camera.right = largeur / 2;
      camera.top = hauteur / 2;
      camera.bottom = -hauteur / 2;
      camera.updateProjectionMatrix();
      maille.position.set(cadre.left + cadre.width / 2 - largeur / 2, hauteur / 2 - cadre.top - cadre.height / 2, 0);
      maille.scale.setScalar(cadre.width / 2);
      const angle = phase * Math.PI / 4;
      maille.material.uniforms.uSoleil.value.set(Math.sin(angle), 0.12, -Math.cos(angle)).normalize();
      rendu.autoClear = false;
      rendu.clearDepth();
      rendu.render(scene, camera);
      rendu.autoClear = true;
    },
  };
}

function creerConstellation() {
  const p = (...c) => new THREE.Vector3(...c);
  const points = [
    p(-1.5, -1, -8), p(-3.5, 1.8, -14), p(1.5, 3.2, -20),
    ...Object.values(ASTRES).map((a) => a.position),
  ];
  const trait = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8 });
  trait.color = uTrait.value;
  const groupe = new THREE.Group();
  const segments = points.slice(1).map((fin, i) => {
    const debut = points[i];
    const maille = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p(0, 0, 0), p(0, 1, 0)]), trait);
    maille.position.copy(debut);
    maille.quaternion.setFromUnitVectors(p(0, 1, 0), fin.clone().sub(debut).normalize());
    maille.userData.longueur = debut.distanceTo(fin);
    groupe.add(maille);
    return maille;
  });
  return {
    groupe,
    trait,
    etoiles: points.slice(0, 3),
    tracer(avancee) {
      segments.forEach((s, i) => {
        const part = THREE.MathUtils.clamp(avancee * segments.length - i, 0, 1);
        s.visible = part > 0;
        s.scale.y = Math.max(part, 0.001) * s.userData.longueur;
      });
    },
  };
}

/* ---------- Ciel ---------- */

function creerEtoiles(nombre, reperes) {
  const positions = [];
  const tailles = [];
  const hasard = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < nombre; i++) {
    positions.push(hasard(-45, 45), hasard(-30, 30), hasard(-150, 4));
    tailles.push(Math.random() < 0.06 ? hasard(0.5, 0.9) : hasard(0.1, 0.3));
  }
  reperes.forEach((r) => {
    positions.push(r.x, r.y, r.z);
    tailles.push(1.1);
  });
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometrie.setAttribute('aTaille', new THREE.Float32BufferAttribute(tailles, 1));
  return new THREE.Points(geometrie, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTemps: { value: 0 }, uTrait, uPresence, uEchelle: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aTaille;
      uniform float uTemps, uEchelle, uPresence;
      varying float vEclat;
      void main() {
        vec4 vue = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * vue;
        gl_PointSize = min(aTaille * uEchelle / -vue.z, uEchelle * .09);
        vEclat = (.65 + .35 * sin(uTemps * 1.4 + position.x * 7.0 + position.y * 3.0)) * smoothstep(1.0, 5.0, -vue.z);
        if (aTaille > 1.0) vEclat *= uPresence;
      }`,
    // Étoile à quatre branches, comme sur les cartes anciennes
    fragmentShader: /* glsl */ `
      uniform vec3 uTrait;
      varying float vEclat;
      void main() {
        vec2 p = abs(gl_PointCoord - .5) * 2.0;
        float branches = 1.0 - smoothstep(.3, .42, pow(p.x, .5) * .62 + pow(p.y, .5) * .62 - .22);
        float coeur = 1.0 - smoothstep(.1, .2, length(p));
        float a = max(branches, coeur) * vEclat;
        if (a < .02) discard;
        gl_FragColor = vec4(uTrait, a);
      }`,
  }));
}

/*
 * Pluie de comètes du contact, placée directement à l'écran : chaque comète retombe en boucle à un endroit différent.
 * `uDensite` = part des comètes visibles ; elle monte à 1 pendant la salve qui salue l'envoi du formulaire.
 */
function creerCometes(nombre) {
  const geometrie = new THREE.InstancedBufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  geometrie.setIndex([0, 1, 2, 0, 2, 3]);
  geometrie.setAttribute('aGraine', new THREE.InstancedBufferAttribute(Float32Array.from({ length: nombre }, (_, i) => (i + Math.random()) / nombre), 1));
  geometrie.instanceCount = nombre;
  const cometes = new THREE.Mesh(geometrie, new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTemps: { value: 0 }, uTrait, uForce: { value: 0 }, uDensite: { value: 0.45 }, uEcran: { value: new THREE.Vector2() } },
    vertexShader: /* glsl */ `
      attribute float aGraine;
      uniform float uTemps, uDensite;
      uniform vec2 uEcran;
      varying vec2 vTrace;
      varying float vEclat, vLongueur;
      float alea(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      void main() {
        float taille = .45 + .55 * alea(aGraine + 3.0);
        float avance = uTemps * mix(.1, .2, taille) + alea(aGraine + 5.0) * 10.0;
        float t = fract(avance);
        vec2 sens = normalize(vec2(-1.0, -.62));
        vec2 travers = vec2(-sens.y, sens.x);
        float cote = max(uEcran.x, uEcran.y);
        // Départ au-dessus ou à droite de l'écran, pour que la pluie en couvre toute la surface
        vec2 depart = vec2(alea(aGraine + floor(avance)) * (uEcran.x + cote) , uEcran.y + 40.0);
        vec2 tete = depart + sens * t * cote * 2.2;
        vLongueur = cote * .24 * taille * smoothstep(0.0, .15, t);
        float demi = mix(8.0, 20.0, taille * taille);
        vec2 point = tete + sens * demi - sens * position.x * (vLongueur + demi) + travers * position.y * demi;
        vTrace = vec2(position.x * (vLongueur + demi) - demi, position.y * demi) / demi;
        vLongueur /= demi;
        vEclat = taille * step(alea(aGraine + 9.0), uDensite) * (1.0 - smoothstep(.7, 1.0, t));
        gl_Position = vec4(point / uEcran * 2.0 - 1.0, 0.0, 1.0);
      }`,
    // Une étoile en tête, une chevelure de traits de burin qui se resserrent
    fragmentShader: /* glsl */ `
      uniform vec3 uTrait;
      uniform float uForce;
      varying vec2 vTrace;
      varying float vEclat, vLongueur;
      void main() {
        vec2 p = abs(vTrace);
        float tete = 1.0 - smoothstep(.3, .42, pow(p.x, .5) * .62 + pow(p.y, .5) * .62 - .22);
        float q = clamp(vTrace.x / vLongueur, 0.0, 1.0);
        float largeur = mix(.42, .16, q);
        float lignes = 1.0 - smoothstep(.25, .6, abs(fract(vTrace.y / largeur * 1.5) - .5) * 2.0);
        float queue = lignes * step(0.0, vTrace.x) * step(p.y, largeur) * pow(1.0 - q, 1.4) * .8;
        float a = max(tete, queue) * vEclat * uForce;
        if (a < .01) discard;
        gl_FragColor = vec4(uTrait, a);
      }`,
  }));
  cometes.frustumCulled = false;
  return cometes;
}

function creerVoute(texture) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = -2;
  const voute = new THREE.Mesh(
    new THREE.CylinderGeometry(95, 95, 122, 64, 1, true),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: { uCarte: { value: texture }, uTrait, uPresence, uForce: { value: 0.2 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uCarte;
        uniform vec3 uTrait;
        uniform float uForce, uPresence;
        varying vec2 vUv;
        void main() {
          float clarte = texture2D(uCarte, vec2(-vUv.x * 2.0, vUv.y)).r;
          float raccord = fract(vUv.x * 2.0);
          float bords = smoothstep(0.0, .25, vUv.y) * smoothstep(1.0, .75, vUv.y) * smoothstep(0.0, .06, raccord) * smoothstep(1.0, .94, raccord);
          gl_FragColor = vec4(uTrait, smoothstep(.22, .8, clarte) * uForce * mix(.5, 1.0, uPresence) * bords);
        }`,
    }),
  );
  voute.renderOrder = -1;
  return voute;
}

/* ---------- Vol de la caméra ---------- */

function creerTrajet() {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  // Sur mobile, l'astre est vu de plus loin pour tenir au-dessus de la fiche.
  const recul = ETROIT.matches ? 9.5 : 5;
  const astres = Object.values(ASTRES);
  const vues = astres.map(({ position: centre, rayon, vue }) => v(...vue).setLength(rayon * recul).add(centre));
  const position = new THREE.CatmullRomCurve3([
    v(0, 0.9, 9.2), v(0.2, 0.55, 5), v(0.75, 0.35, 1.2), v(0.6, 0.3, -2.4),
    v(-2.2, 0.8, -8),
    ...(ETROIT.matches ? [v(-2, 2.4, -8.5), v(1.5, 3.8, -6)] : [v(-3, 2.6, -14), v(2, 4.4, -19.5)]),
    ...vues,
    v(-5, -6, -73), v(0, -6, -78), v(2, -8, -80),
  ], false, 'centripetal');
  const regard = new THREE.CatmullRomCurve3([
    v(0, 0, 0), v(0, 0.1, -1), v(0, 0.2, -4), v(0, 0.8, -12),
    v(1, 1.6, -20), v(5, 2.4, -28), astres[0].position,
    ...astres.map((a) => a.position),
    CEINTURE.clone().add(v(0, -9, 0)), v(8, 14, -140), v(-6, -24, -140),
  ], false, 'centripetal');
  return { position, regard };
}

/* ---------- Assemblage ---------- */

export async function creerObservatoire(canvas, vol) {
  const [texture] = await Promise.all([
    new THREE.TextureLoader().loadAsync(carteDuCiel),
    document.fonts.load('54px Regards'),
  ]);

  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  rendu.outputColorSpace = THREE.LinearSRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 260);
  await souffler();
  const armillaire = creerArmillaire();
  await souffler();
  const magimix = creerMagimix();
  const soleil = creerSoleil();
  const lointains = [...['purse', 'nishikidori', 'moutet', 'eurotyre', 'plesio'].map((nom, i) =>
    creerAstre(ASTRES[nom], i * 1.7)), soleil];
  await souffler();
  const ceinture = creerCeinture(PETIT.matches ? 90 : 190);
  const constellation = creerConstellation();
  const lune = creerLuneDuCadran();
  await souffler();
  const etoiles = creerEtoiles(PETIT.matches ? 800 : 1800, constellation.etoiles);
  const cometes = creerCometes(PETIT.matches ? 34 : 70);
  const voute = creerVoute(texture);
  scene.add(armillaire.groupe, magimix.groupe, ...lointains.map((a) => a.groupe), ceinture.groupe, constellation.groupe, etoiles, voute, cometes);

  let trajet = creerTrajet();
  ETROIT.addEventListener('change', () => { trajet = creerTrajet(); });
  const regard = new THREE.Vector3();
  const souris = { x: 0, y: 0 };
  const suivi = { x: 0, y: 0 };
  let largeur = 0;
  let hauteur = 0;
  let ratio = Math.min(devicePixelRatio, PETIT.matches ? 1.75 : 2);

  function dimensionner() {
    largeur = innerWidth;
    hauteur = canvas.clientHeight;
    rendu.setPixelRatio(ratio);
    rendu.setSize(largeur, hauteur, false);
    camera.aspect = largeur / hauteur;
    camera.updateProjectionMatrix();
    cometes.material.uniforms.uEcran.value.set(largeur, hauteur);
    etoiles.material.uniforms.uEchelle.value = hauteur * rendu.getPixelRatio() * 0.9;
  }
  dimensionner();
  addEventListener('resize', dimensionner);
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    souris.x = (e.clientX / innerWidth) * 2 - 1;
    souris.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  // Les anneaux arrivent en désordre et se mettent en place
  const entree = gsap.timeline({ paused: true });
  armillaire.anneaux.forEach((a, i) => {
    entree.from(a.rotation, { x: `+=${2 + i * 0.5}`, z: `-=${1.5 + i * 0.3}`, duration: 2.6, ease: 'expo.out' }, i * 0.05);
  });
  entree.from(armillaire.groupe.scale, { x: 0.6, y: 0.6, z: 0.6, duration: 2.4, ease: 'expo.out' }, 0);

  // Décale l'image pour laisser la place au texte : [x, y] en part de l'écran
  function decalage(e) {
    const depart = ETROIT.matches ? [0, -0.15] : [0.23, 0.02];
    const arrivee = ETROIT.matches ? [0, -0.27] : [-0.27, 0];
    const a = 1 - THREE.MathUtils.smoothstep(e, 0.14, 1.4);
    const b = THREE.MathUtils.smoothstep(e, 5, 7) * (1 - THREE.MathUtils.smoothstep(e, DERNIER + 0.1, DERNIER + 1));
    return [depart[0] * a + arrivee[0] * b, depart[1] * a + arrivee[1] * b];
  }

  // Appareil trop lent (moins de 27 images/s) : le ciel perd en finesse jusqu'à redevenir fluide
  const cadence = { duree: 1 / 60, precedente: 0, depuis: 0 };
  function adapterFinesse(temps) {
    const ecart = temps - cadence.precedente;
    cadence.precedente = temps;
    if (ecart > 0.25) cadence.depuis = temps;
    else cadence.duree += (ecart - cadence.duree) * 0.05;
    if (temps - cadence.depuis < 2 || cadence.duree < 1 / 27 || ratio <= 0.8) return;
    ratio = Math.max(0.8, ratio * 0.8);
    Object.assign(cadence, { duree: 1 / 60, depuis: temps });
    dimensionner();
  }

  function rendre(temps) {
    adapterFinesse(temps);
    const e = vol.etape();
    const p = e / DERNIERE_ETAPE;
    suivi.x += (souris.x - suivi.x) * 0.045;
    suivi.y += (souris.y - suivi.y) * 0.045;

    trajet.position.getPoint(p, camera.position);
    trajet.regard.getPoint(p, regard);
    if (ETROIT.matches) {
      const recul = 1 - THREE.MathUtils.smoothstep(e, 0, 1);
      camera.position.z += recul * 4.5;
    }
    camera.position.x += suivi.x * 0.25;
    camera.position.y -= suivi.y * 0.18;
    camera.lookAt(regard);
    camera.rotateZ(Math.sin(Math.min(e / 7, 1) * Math.PI) * -0.16);

    const [dx, dy] = decalage(e);
    camera.setViewOffset(largeur, hauteur, -dx * largeur, -dy * hauteur, largeur, hauteur);

    armillaire.groupe.rotation.set(0.16 + suivi.y * 0.22, suivi.x * 0.45 + 0.35, 0);
    armillaire.cage.rotation.y = temps * 0.1 + e * 0.7;
    armillaire.groupe.visible = e < 4.2;
    magimix.boule.rotation.y = 1.2 + temps * 0.06;
    magimix.disque.rotation.y = temps * 0.03;
    magimix.lunes.rotation.y = temps * 0.12;
    // Les astres s'éteignent derrière les sections de texte (À propos, Compétences, Contact)
    const presence = e < 3.5
      ? 1 - THREE.MathUtils.smoothstep(e, 2.2, 3.4)
      : THREE.MathUtils.smoothstep(e, 3.95, 4.3) * (1 - THREE.MathUtils.smoothstep(e, DERNIER + 0.4, DERNIER + 1));
    const roches = THREE.MathUtils.smoothstep(e, DERNIER + 0.4, DERNIER + 0.95) * vol.roches.presence;
    [magimix, ...lointains].forEach(({ groupe }) => {
      groupe.visible = presence > 0.001;
      groupe.scale.setScalar(Math.max(presence, 0.001));
    });
    // Les deux derniers astres se lèvent à leur tour : visibles plus tôt, ils passeraient derrière les textes
    const lever = (etape) => presence * THREE.MathUtils.smoothstep(e, etape - 0.95, etape - 0.25);
    const plesio = lointains.at(-2).groupe;
    plesio.visible = lever(DERNIER - 1) > 0.001;
    plesio.scale.setScalar(Math.max(lever(DERNIER - 1), 0.001));
    // Le soleil reste allumé au milieu de la ceinture d'astéroïdes
    const eclat = Math.max(lever(DERNIER), roches);
    soleil.groupe.visible = eclat > 0.001;
    soleil.groupe.scale.setScalar(Math.max(eclat, 0.001));
    soleil.couronne.quaternion.copy(camera.quaternion);
    soleil.couronne.rotateZ(temps * 0.04);
    uPresence.value = presence;
    constellation.trait.opacity = presence * 0.8;
    lointains.forEach((a) => { a.boule.rotation.y += 0.0008; });
    // Le trait atteint chaque astre en même temps que la caméra
    constellation.tracer(e < 7 ? THREE.MathUtils.smoothstep(e, 0.9, 7) * 3 / (DERNIER - 4) : (e - 4) / (DERNIER - 4));
    ceinture.groupe.visible = roches > 0.001;
    ceinture.groupe.scale.setScalar(0.4 + 0.6 * roches);
    ceinture.roches.rotation.y = temps * 0.025;
    voute.position.copy(camera.position).multiplyScalar(0.75);
    etoiles.material.uniforms.uTemps.value = temps;
    voute.rotation.y = temps * 0.004;
    const pluie = THREE.MathUtils.smoothstep(e, DERNIERE_ETAPE - 0.7, DERNIERE_ETAPE - 0.1);
    cometes.visible = pluie > 0.001;
    cometes.material.uniforms.uForce.value = pluie;
    cometes.material.uniforms.uTemps.value = temps;

    rendu.render(scene, camera);
    lune.rendre(rendu, vol.lune, largeur, hauteur);
  }

  // Compile les matières hors du fil principal quand le navigateur le permet
  await rendu.compileAsync(scene, camera);
  rendre(0);
  canvas.classList.add('pret');

  const visee = new THREE.Raycaster();
  const pointeur = new THREE.Vector2();
  const boules = Object.keys(ASTRES).map((nom, i) => {
    const { boule } = [magimix, ...lointains][i];
    boule.userData.nom = nom;
    return boule;
  });

  return {
    rendre,
    entrer: () => entree.play(),
    salve() {
      gsap.timeline()
        .to(cometes.material.uniforms.uDensite, { value: 1, duration: 0.6 })
        .to(cometes.material.uniforms.uDensite, { value: 0.45, duration: 2 }, 4);
    },
    astreSous(x, y) {
      if (uPresence.value < 0.5) return null;
      visee.setFromCamera(pointeur.set((x / largeur) * 2 - 1, 1 - (y / hauteur) * 2), camera);
      return visee.intersectObjects(boules, false)[0]?.object.userData.nom ?? null;
    },
    changerMode(jour, immediat = false) {
      const cible = new THREE.Color(jour ? C.encre : C.sable);
      gsap.to(uTrait.value, { r: cible.r, g: cible.g, b: cible.b, duration: immediat ? 0 : 0.8 });
      gsap.to(voute.material.uniforms.uForce, { value: jour ? 0.26 : 0.2, duration: immediat ? 0 : 0.8 });
      const clair = new THREE.Color(jour ? C.papier : C.sable);
      scene.traverse(({ material }) => {
        const u = material?.uniforms?.uClair;
        if (!u || material.userData.couleurFixe) return;
        u.origine ??= u.value.clone();
        const c = jour ? clair : u.origine;
        gsap.to(u.value, { r: c.r, g: c.g, b: c.b, duration: immediat ? 0 : 0.8 });
      });
    },
  };
}

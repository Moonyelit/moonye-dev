/* Études de cas : fenêtres <dialog> ouvertes par un bouton ou par un clic sur l'astre du projet. */
export function initialiserEtudes({ bloquer, liberer }) {
  const ouvrir = (nom) => {
    const etude = document.querySelector(`#etude-${nom}`);
    etude.showModal();
    etude.scrollTop = 0;
    bloquer();
  };

  document.querySelectorAll('[data-etude]').forEach((bouton) => {
    bouton.addEventListener('click', () => ouvrir(bouton.dataset.etude));
  });
  document.querySelectorAll('.etude').forEach((etude) => {
    etude.querySelector('.etude__fermer').addEventListener('click', () => etude.close());
    etude.addEventListener('close', liberer);
  });
  return ouvrir;
}

/* Projets personnels : la vidéo se lit au survol, au clavier ou au toucher, jamais toute seule. */
export function initialiserVideos() {
  document.querySelectorAll('.roche').forEach((roche) => {
    const video = roche.querySelector('video');
    const bouton = roche.querySelector('.roche__vue');
    const lire = (oui) => {
      roche.classList.toggle('lecture', oui);
      bouton.setAttribute('aria-pressed', oui);
      if (oui) video.play().catch(() => {});
      else video.pause();
    };
    bouton.addEventListener('click', () => lire(video.paused));
    bouton.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && lire(true));
    bouton.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && lire(false));
    new IntersectionObserver(([{ isIntersecting }]) => !isIntersecting && !video.paused && lire(false)).observe(video);
  });
}

/*========== scroll reveal ==========*/
ScrollReveal({
    reset: true,
    distance: "80px",
    duration: 2000,
    delay: 200,
  });
  
  ScrollReveal().reveal(".home-content, .heading", { origin: "top" });
  ScrollReveal().reveal(
    ".home-img img, .services-container, .portfolio-box, .contact form",
    { origin: "bottom" }
  );
  ScrollReveal().reveal(".home-content h1, . img", { origin: "left" });
  ScrollReveal().reveal(".home-content h3, .home-content p, .about-content", {
    origin: "right",
  });


  /*========== masquer le chargement une fois que c'est fini  ==========*/
  window.addEventListener('load', function() {
    setTimeout(function() {
        document.getElementById('loader').classList.add('hidden');
    }, 1000);
  });

  /*========== lazy-load des vidéos d'aperçu du portfolio ==========*/
  const portfolioVideos = document.querySelectorAll('.portfolio-preview[data-src]');

  const videoObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      const video = entry.target;
      if (entry.isIntersecting) {
        if (!video.src) {
          video.src = video.dataset.src;
          video.load();
        }
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }, { rootMargin: '200px' });

  portfolioVideos.forEach((video) => videoObserver.observe(video));


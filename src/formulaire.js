const CLE_RECAPTCHA = '6Ldps8QqAAAAACU9Keo7BRY24Qjy_Pr67eMSSvD4';

export function initialiserFormulaire() {
  const formulaire = document.querySelector('#formulaire');
  const etat = document.querySelector('#formulaire-etat');
  const bouton = formulaire.querySelector('[type="submit"]');

  // Le script de Google est lourd : chargé seulement à l'approche du formulaire.
  new IntersectionObserver(([entree], observateur) => {
    if (!entree.isIntersecting) return;
    observateur.disconnect();
    window.afficherRecaptcha = () => window.grecaptcha.render('recaptcha', {
      sitekey: CLE_RECAPTCHA,
      theme: document.documentElement.classList.contains('jour') ? 'light' : 'dark',
    });
    const script = document.createElement('script');
    script.src = 'https://www.google.com/recaptcha/api.js?onload=afficherRecaptcha&render=explicit&hl=fr';
    script.async = true;
    document.head.append(script);
  }, { rootMargin: '600px' }).observe(formulaire);

  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!window.grecaptcha?.getResponse?.()) {
      etat.textContent = 'Cochez la case « Je ne suis pas un robot » avant d\'envoyer.';
      return;
    }
    bouton.disabled = true;
    etat.textContent = 'Envoi en cours…';
    try {
      const reponse = await fetch(formulaire.action, {
        method: 'POST',
        body: new FormData(formulaire),
        headers: { Accept: 'application/json' },
      });
      if (!reponse.ok) throw new Error(`Formspree a répondu ${reponse.status}`);
      formulaire.reset();
      document.dispatchEvent(new Event('message-envoye'));
      etat.textContent = 'Message envoyé, merci ! Je vous réponds dès que possible.';
    } catch (erreur) {
      console.error(erreur);
      etat.textContent = 'Le message n\'est pas parti. Réessayez dans un instant, ou écrivez-moi sur LinkedIn.';
    } finally {
      window.grecaptcha.reset();
      bouton.disabled = false;
    }
  });
}

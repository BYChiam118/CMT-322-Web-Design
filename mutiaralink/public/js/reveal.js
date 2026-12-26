/* Scroll reveal for home page cards. Purely visual: without JS, or with reduced motion, everything is simply visible.
   Cards that arrive from the server are passed to revealCards() after they are drawn. */
(function () {
  let observer = null;
  const wanted = 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.revealCards = function (items) {
    if (!wanted) return;
    observer = observer || new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-in'); observer.unobserve(entry.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    document.documentElement.classList.add('js-reveal');
    items.forEach((el, i) => { el.style.transitionDelay = (i % 3) * 90 + 'ms'; observer.observe(el); });
  };
  window.revealCards(document.querySelectorAll('.reveal'));
})();

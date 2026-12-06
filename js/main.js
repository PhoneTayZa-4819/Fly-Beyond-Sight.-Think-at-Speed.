/* VORTEX X1: core behaviour (icons, sticky nav, motion, toast).
   Plain scripts (no modules) so the page also works when opened straight from disk. */
(function () {
  'use strict';

  var VX = (window.VX = window.VX || {});
  var root = document.documentElement;
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  VX.prefersReducedMotion = function () { return reduceQuery.matches; };

  /* ---------- Icons ---------- */
  VX.renderIcons = function () {
    var lucide = window.lucide;
    if (!lucide || typeof lucide.createIcons !== 'function') return;
    lucide.createIcons({
      icons: lucide.icons,
      attrs: { 'aria-hidden': 'true', focusable: 'false', 'stroke-width': 1.75 }
    });
  };
  VX.renderIcons();

  /* ---------- Toast ---------- */
  var toastEl = document.getElementById('toast');
  var toastText = toastEl ? toastEl.querySelector('.toast__text') : null;
  var toastTimer = null;
  VX.toast = function (message) {
    if (!toastEl || !toastText) return;
    toastText.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-visible'); }, 4500);
  };

  /* ---------- Sticky sub-nav: active section + scroll progress ---------- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.subnav__links a'));
  var sectionMap = new Map();
  navLinks.forEach(function (link) {
    var target = document.querySelector(link.getAttribute('href'));
    if (target) sectionMap.set(target, link);
  });

  function setActive(link) {
    navLinks.forEach(function (l) {
      if (l === link) l.setAttribute('aria-current', 'true');
      else l.removeAttribute('aria-current');
    });
    if (link && link.scrollIntoView && window.innerWidth < 900) {
      var list = link.parentElement.parentElement;
      var left = link.offsetLeft - list.clientWidth / 2 + link.clientWidth / 2;
      list.scrollTo({ left: left, behavior: VX.prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }

  if ('IntersectionObserver' in window && sectionMap.size) {
    var sectionObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setActive(sectionMap.get(entry.target));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sectionMap.forEach(function (_link, section) { sectionObserver.observe(section); });

    // Clear the highlight while the hero is on screen
    var hero = document.getElementById('top');
    if (hero) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) setActive(null);
      }, { rootMargin: '-45% 0px -50% 0px' }).observe(hero);
    }
  }

  var progressBar = document.querySelector('.subnav__progress span');
  var progressQueued = false;
  function updateProgress() {
    progressQueued = false;
    if (!progressBar) return;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progressBar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
  }
  window.addEventListener('scroll', function () {
    if (!progressQueued) { progressQueued = true; requestAnimationFrame(updateProgress); }
  }, { passive: true });
  updateProgress();

  /* ---------- "Launch demo" buttons start the campus mission in the lab ---------- */
  document.querySelectorAll('[data-launch-demo]').forEach(function (el) {
    el.addEventListener('click', function () {
      document.dispatchEvent(new CustomEvent('vx:launch-demo'));
    });
  });

  /* ---------- Motion (GSAP + ScrollTrigger) ---------- */
  function initMotion() {
    var gsap = window.gsap;
    var motionAllowed = root.classList.contains('motion') && !VX.prefersReducedMotion();
    if (!motionAllowed || !gsap) {
      root.classList.remove('motion');
      return;
    }
    window.__vxMotionReady = true;

    // One orchestrated entrance: the hero.
    var heroTl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    heroTl
      .fromTo('.hero__img', { scale: 1.08 }, { scale: 1, duration: 2.6, ease: 'power2.out' }, 0)
      .fromTo('.hero__line', { yPercent: 45, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.05, stagger: 0.14 }, 0.1)
      .fromTo('.hero__lead, .hero__ctas, .hero__specs', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, stagger: 0.1 }, 0.55);

    var ScrollTrigger = window.ScrollTrigger;
    if (!ScrollTrigger) {
      root.classList.remove('motion');
      return;
    }
    gsap.registerPlugin(ScrollTrigger);

    // Chapters: copy rises in once; photos drift slightly (parallax).
    gsap.utils.toArray('.chapter').forEach(function (chapter) {
      var body = chapter.querySelector('.chapter__body');
      if (body) {
        gsap.fromTo(body, { y: 48, opacity: 0 }, {
          y: 0, opacity: 1, duration: 1, ease: 'power3.out',
          scrollTrigger: { trigger: chapter, start: 'top 78%', once: true }
        });
      }
      var img = chapter.querySelector('.chapter__media img');
      if (img) {
        gsap.fromTo(img, { yPercent: -4.5 }, {
          yPercent: 4.5, ease: 'none',
          scrollTrigger: { trigger: chapter, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      }
    });

    // Autonomy map: the route draws itself as you scroll, the drone rides the line.
    var route = document.querySelector('.route');
    var drone = document.querySelector('.route-drone');
    if (route && drone && typeof route.getTotalLength === 'function') {
      var total = route.getTotalLength();
      var waypoints = Array.prototype.slice.call(document.querySelectorAll('.waypoints circle'));
      var stops = waypoints.map(function (wp) {
        var cx = +wp.getAttribute('cx');
        var cy = +wp.getAttribute('cy');
        var best = 0;
        var bestDist = Infinity;
        for (var i = 0; i <= 400; i++) {
          var pt = route.getPointAtLength((i / 400) * total);
          var d = (pt.x - cx) * (pt.x - cx) + (pt.y - cy) * (pt.y - cy);
          if (d < bestDist) { bestDist = d; best = i / 400; }
        }
        return best;
      });

      var placeDrone = function (progress) {
        var pt = route.getPointAtLength(progress * total);
        drone.setAttribute('transform', 'translate(' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + ')');
        waypoints.forEach(function (wp, i) { wp.classList.toggle('is-hit', progress >= stops[i] - 0.002); });
      };
      placeDrone(0);

      var state = { p: 0 };
      gsap.to(state, {
        p: 1,
        ease: 'none',
        scrollTrigger: { trigger: '#chapter-autonomy', start: 'top 70%', end: 'bottom 35%', scrub: 0.6 },
        onUpdate: function () {
          route.style.strokeDashoffset = String(1 - state.p);
          placeDrone(state.p);
        }
      });
    }

    // If the visitor switches on reduced motion mid-visit, stop everything.
    var stopAll = function () {
      if (!reduceQuery.matches) return;
      ScrollTrigger.getAll().forEach(function (t) { t.kill(); });
      gsap.globalTimeline.clear();
      gsap.set('[data-hero-reveal], .chapter__body, .hero__img, .chapter__media img', { clearProps: 'all' });
      root.classList.remove('motion');
      if (route) route.style.strokeDashoffset = '0';
      if (drone) drone.setAttribute('transform', 'translate(650 105)');
    };
    if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', stopAll);
  }

  initMotion();
})();

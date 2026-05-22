window.__timelines = window.__timelines || {};

const tl = gsap.timeline({ paused: true });

function sceneIn(scene, at) {
  tl.set(scene, { opacity: 1, filter: "blur(0px)" }, at);
  tl.fromTo(scene, { x: 90, filter: "blur(12px)" }, { x: 0, filter: "blur(0px)", duration: 0.75, ease: "power3.out" }, at);
}

function sceneOut(scene, at) {
  tl.to(scene, { opacity: 0, x: -70, filter: "blur(10px)", duration: 0.55, ease: "power2.inOut" }, at);
}

sceneIn("#scene-open", 0);
tl.from(".brand-lockup .eyebrow", { opacity: 0, y: 18, duration: 0.6 }, 0.28);
tl.from(".brand-lockup h1", { opacity: 0, y: 34, duration: 0.8, ease: "power3.out" }, 0.62);
tl.from(".brand-lockup .subtitle", { opacity: 0, y: 24, duration: 0.65 }, 1.18);
tl.from(".hero-phone", { opacity: 0, x: 130, rotate: 9, duration: 1, ease: "power3.out" }, 0.55);
tl.to(".thread-a", { x: 120, duration: 3.5, ease: "sine.inOut" }, 0.1);
tl.to(".thread-b", { x: -110, duration: 3.5, ease: "sine.inOut" }, 0.2);
sceneOut("#scene-open", 3.65);

sceneIn("#scene-home-search", 4);
tl.from("#scene-home-search .scene-copy", { opacity: 0, y: 36, duration: 0.65 }, 4.25);
tl.from("#scene-home-search .large-phone", { opacity: 0, x: 140, duration: 0.75, ease: "power3.out" }, 4.35);
tl.from("#scene-home-search .feature-tags span", { opacity: 0, y: 18, stagger: 0.08, duration: 0.34 }, 5.05);
tl.from("#scene-home-search .result-card", { opacity: 0, x: 46, stagger: 0.18, duration: 0.5 }, 5.8);
tl.to("#scene-home-search .carousel", { backgroundPosition: "160px 0", duration: 2.2, ease: "sine.inOut" }, 5.1);
sceneOut("#scene-home-search", 8.65);

sceneIn("#scene-category-ranking", 9);
tl.from("#scene-category-ranking .category-phone", { opacity: 0, x: -120, duration: 0.75, ease: "power3.out" }, 9.25);
tl.from("#scene-category-ranking .ranking-card", { opacity: 0, y: 40, stagger: 0.16, duration: 0.52 }, 9.85);
tl.from("#scene-category-ranking .scene-copy", { opacity: 0, x: 55, duration: 0.6 }, 10.15);
tl.to("#scene-category-ranking .category-ui aside b", { scale: 1.05, duration: 0.28, yoyo: true, repeat: 1 }, 11.1);
tl.to("#scene-category-ranking .first", { y: -10, duration: 0.45, yoyo: true, repeat: 1 }, 11.55);
sceneOut("#scene-category-ranking", 13.65);

sceneIn("#scene-detail", 14);
tl.from("#scene-detail .scene-copy", { opacity: 0, y: 34, duration: 0.65 }, 14.25);
tl.from("#scene-detail .detail-phone", { opacity: 0, scale: 0.94, duration: 0.8, ease: "power3.out" }, 14.35);
tl.from("#scene-detail .gallery span", { opacity: 0, scale: 0.92, stagger: 0.12, duration: 0.45 }, 15.05);
tl.from("#scene-detail .size-table .spec-row", { opacity: 0, x: 24, stagger: 0.1, duration: 0.45 }, 15.75);
tl.from("#scene-detail .report-row", { opacity: 0, x: 28, duration: 0.45 }, 16.55);
tl.from("#scene-detail button", { opacity: 0, y: 24, duration: 0.48 }, 17.05);
tl.from("#scene-detail .detail-callouts span", { opacity: 0, y: 18, stagger: 0.11, duration: 0.36 }, 17.5);
tl.to("#scene-detail button", { boxShadow: "0 0 0 8px rgba(183,150,86,0.18)", duration: 0.45, yoyo: true, repeat: 3 }, 18.35);
sceneOut("#scene-detail", 20.65);

sceneIn("#scene-color-card", 21);
tl.from("#scene-color-card .color-phone", { opacity: 0, x: -90, duration: 0.65 }, 21.25);
tl.from("#scene-color-card .scene-copy", { opacity: 0, x: 54, duration: 0.58 }, 21.42);
tl.from("#scene-color-card .swatch-board span", { opacity: 0, scale: 0.82, stagger: 0.07, duration: 0.36 }, 22.05);
tl.from("#scene-color-card .color-result", { opacity: 0, y: 22, duration: 0.45 }, 22.75);
sceneOut("#scene-color-card", 24.65);

sceneIn("#scene-admin", 25);
tl.from("#scene-admin .desktop", { opacity: 0, y: 70, scale: 0.96, duration: 0.78, ease: "power3.out" }, 25.22);
tl.from("#scene-admin .admin-layout aside span", { opacity: 0, x: -22, stagger: 0.06, duration: 0.3 }, 25.95);
tl.from("#scene-admin .metric-row i", { opacity: 0, y: 20, stagger: 0.08, duration: 0.38 }, 26.2);
tl.from("#scene-admin .admin-grid section", { opacity: 0, y: 30, stagger: 0.08, duration: 0.42 }, 26.55);
tl.from("#scene-admin .final-brand p", { opacity: 0, y: 18, duration: 0.5 }, 27.15);
tl.from("#scene-admin .final-brand h2", { opacity: 0, y: 24, duration: 0.58 }, 27.55);
tl.from("#scene-admin .final-brand span", { opacity: 0, y: 16, duration: 0.44 }, 28.12);
tl.to("#scene-admin", { opacity: 0, duration: 0.65, ease: "power2.inOut" }, 29.35);

window.__timelines["baoyi-promo"] = tl;

(() => {
  'use strict';
  const cfg = window.LP_CONFIG || {};
  const $ = (s, parent = document) => parent.querySelector(s);
  const $$ = (s, parent = document) => [...parent.querySelectorAll(s)];
  const counts = { basico: cfg.produto?.basicoQuantidade || '+1.500', premium: cfg.produto?.premiumQuantidade || '+4.000' };
  $$('[data-count]').forEach(el => { el.textContent = counts[el.dataset.count]; });
  $$('[data-guarantee]').forEach(el => { el.textContent = String(cfg.produto?.garantiaDias || 7); });
  $('#year').textContent = new Date().getFullYear();
  if (cfg.suporteEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.suporteEmail)) {
    $('#support-link').href = 'mailto:' + cfg.suporteEmail;
    $('#support-link').hidden = false;
  }

  const storage = {
    get(key) { try { return sessionStorage.getItem('kpop-' + key); } catch { return null; } },
    set(key, value) { try { sessionStorage.setItem('kpop-' + key, value); } catch { /* local preview works without storage */ } }
  };
  const started = Date.now();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastFocus = null;
  let promoSeen = storage.get('promo-seen') === '1';
  let checkoutInProgress = false;
  let spinning = false;

  function closeModal(dialog) {
    if (!dialog?.open) return;
    dialog.close();
  }
  function openModal(dialog) {
    if (!dialog || dialog.open) return;
    const existing = $('dialog[open]');
    if (existing) existing.close();
    else lastFocus = document.activeElement;
    dialog.showModal();
    document.body.classList.add('modal-open');
  }
  $$('dialog').forEach(dialog => {
    $$('[data-close]', dialog).forEach(button => button.addEventListener('click', () => closeModal(dialog)));
    dialog.addEventListener('click', event => {
      const r = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) closeModal(dialog);
    });
    dialog.addEventListener('close', () => {
      if (!$('dialog[open]')) document.body.classList.remove('modal-open');
      if (lastFocus?.isConnected && !$('dialog[open]')) lastFocus.focus({ preventScroll: true });
    });
  });
  $('#choose-basic').addEventListener('click', () => openModal($('#upgrade-modal')));

  // Apenas parâmetros de campanha. Não copia parâmetros arbitrários para o checkout.
  function checkoutUrl(plan) {
    const raw = cfg.checkout?.[plan];
    if (typeof raw !== 'string' || !raw.trim()) return null;
    let url;
    try { url = new URL(raw.trim()); } catch { return null; }
    if (url.protocol !== 'https:') return null;
    if (cfg.repassarUTM !== false) {
      const allowed = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id', 'src', 'sck', 'fbclid', 'gclid', 'ttclid'];
      const search = new URLSearchParams(window.location.search);
      allowed.forEach(key => { if (search.has(key) && !url.searchParams.has(key)) url.searchParams.set(key, search.get(key)); });
    }
    return url.href;
  }
  $$('[data-checkout]').forEach(link => {
    const url = checkoutUrl(link.dataset.checkout);
    if (url) link.href = url;
    link.addEventListener('click', event => {
      const target = checkoutUrl(link.dataset.checkout);
      if (!target) {
        event.preventDefault();
        $('#config-detail').textContent = 'Campo: checkout.' + link.dataset.checkout + ' — use um link completo que comece com https://';
        openModal($('#checkout-config-modal'));
        return;
      }
      link.href = target;
      checkoutInProgress = true;
      storage.set('checkout-clicked', '1');
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
        const dialog = $('dialog[open]');
        if (dialog) closeModal(dialog);
      }
    });
  });

  const rail = $('#product-rail');
  $$('[data-filter]').forEach(button => button.addEventListener('click', () => {
    $$('[data-filter]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
    $$('.product-card').forEach(card => { card.hidden = button.dataset.filter !== 'all' && card.dataset.category !== button.dataset.filter; });
    rail.scrollTo({ left: 0, behavior: 'instant' });
  }));
  $$('[data-scroll]').forEach(button => button.addEventListener('click', () => {
    rail.scrollBy({ left: (button.dataset.scroll === 'prev' ? -1 : 1) * rail.clientWidth * .8, behavior: reduceMotion ? 'instant' : 'smooth' });
  }));

  function showPromo(manual = false) {
    if (cfg.roleta?.ativa === false) return;
    if ($('dialog[open]') || checkoutInProgress) return;
    if (!manual && (promoSeen || storage.get('checkout-clicked') || Date.now() - started < (cfg.roleta?.esperaSegundos ?? 20) * 1000)) return;
    promoSeen = true;
    storage.set('promo-seen', '1');
    openModal($('#promo-modal'));
  }
  if (cfg.roleta?.ativa === false) $('#open-promo').hidden = true;
  $('#open-promo').addEventListener('click', () => showPromo(true));
  // Exit intent no desktop: só após engajamento e no máximo uma vez por sessão.
  // Não intercepta o botão voltar nem tenta impedir o fechamento da aba.
  document.addEventListener('mouseout', event => {
    if (event.relatedTarget === null && event.clientY <= 0 && window.matchMedia('(pointer: fine)').matches) showPromo();
  });
  $('#spin-wheel').addEventListener('click', () => {
    if (spinning) return;
    spinning = true;
    $('#spin-wheel').disabled = true;
    $('#spin-wheel').textContent = 'REVELANDO SEU BENEFÍCIO…';
    $('#wheel').style.transform = 'rotate(2130deg)'; // 330°: setor Premium alinhado ao ponteiro.
    window.setTimeout(() => {
      $('#wheel-view').hidden = true;
      $('#wheel-result').hidden = false;
      $('#promo-modal').setAttribute('aria-labelledby', 'promo-result-title');
      $('#wheel-result h2').id = 'promo-result-title';
      spinning = false;
      if ($('#promo-modal').open) $('#wheel-result [data-checkout]').focus({ preventScroll: true });
    }, reduceMotion ? 80 : 3900);
  });

  const sticky = $('.sticky-offer');
  const hero = $('.hero');
  const plans = $('#planos');
  let scheduled = false;
  function updateSticky() {
    const planRect = plans.getBoundingClientRect();
    const plansInView = planRect.top < window.innerHeight && planRect.bottom > 0;
    sticky.classList.toggle('is-visible', hero.getBoundingClientRect().bottom < 0 && !plansInView);
    sticky.inert = !sticky.classList.contains('is-visible');
    scheduled = false;
  }
  window.addEventListener('scroll', () => { if (!scheduled) { scheduled = true; requestAnimationFrame(updateSticky); } }, { passive: true });
  window.addEventListener('resize', updateSticky);
  window.addEventListener('pageshow', () => { checkoutInProgress = false; updateSticky(); });
  updateSticky();
})();

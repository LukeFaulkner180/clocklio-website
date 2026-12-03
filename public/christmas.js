import { clockxPlan } from './pricing.js?v=3';

export const CHRISTMAS_OFFER = Object.freeze({
  code: 'CHRISTMAS10',
  percentOff: 10,
  startsAt: '2026-12-01T00:00:00Z',
  endsAt: '2027-01-01T00:00:00Z',
});

export function christmasOfferActive(now = Date.now()) {
  const timestamp = Number(now);
  return Number.isFinite(timestamp) && timestamp >= Date.parse(CHRISTMAS_OFFER.startsAt)
    && timestamp < Date.parse(CHRISTMAS_OFFER.endsAt);
}

export function christmasQuote(packageCode, employees, billing, now = Date.now()) {
  if (!christmasOfferActive(now) || packageCode !== 'clocking' || billing !== 'year') return null;
  const plan = clockxPlan(employees);
  if (!plan) return null;
  const discountPence = Math.round(plan.price * CHRISTMAS_OFFER.percentOff / 100);
  return { employeeLimit: plan.employeeLimit, originalPence: plan.price,
    discountPence, firstYearPence: plan.price - discountPence };
}

const money = pence => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100);
const storageKey = 'dayridge_christmas_offer_2026_dismissed';

export function initialiseChristmas() {
  const base = new URL('./', import.meta.url);
  const brand = document.querySelector('[data-header] .brand');
  const logo = brand?.querySelector('img');
  // Remove November's logo even when this page was previously generated with it.
  if (logo?.src.includes('dayridge-logo-horizontal-remembrance.svg')) {
    logo.src = new URL('assets/dayridge-logo-horizontal.svg?v=5', base).href;
  }

  const query = new URLSearchParams(location.search);
  const contactForm = document.getElementById('contact-form');
  const offerEnquiry = contactForm && query.get('offer') === CHRISTMAS_OFFER.code;
  if (!christmasOfferActive() && !offerEnquiry) return;

  const styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('christmas.css?v=1', base).href;
  document.head.append(styles);

  const enquiryURL = new URL('contact/', base);
  enquiryURL.search = new URLSearchParams({ topic: 'plan', package: 'clocking', billing: 'year', offer: CHRISTMAS_OFFER.code });
  let enquiryNote;
  if (offerEnquiry) {
    enquiryNote = document.createElement('p');
    enquiryNote.className = 'dr-christmas-enquiry';
    enquiryNote.setAttribute('role', 'status');
    contactForm.prepend(enquiryNote);
    if (christmasOfferActive()) {
      enquiryNote.textContent = 'Christmas offer: 10% off your first year of annual Clockx. We will confirm your discounted subscription before payment. Offer ends 31 December 2026.';
      contactForm.elements.namedItem('message').value = "I'd like to use CHRISTMAS10 for 10% off the first year of a new annual Clockx subscription. Please confirm the discounted price and help me get started.";
    } else {
      enquiryNote.textContent = 'The Christmas offer ended on 31 December 2026. Contact us for current Clockx pricing.';
      return;
    }
  }

  document.body.classList.add('christmas-season');
  let hat;
  if (brand) {
    hat = document.createElement('img');
    hat.className = 'dr-santa-hat';
    hat.src = new URL('assets/christmas-hat.svg', base).href;
    hat.alt = '';
    hat.setAttribute('aria-hidden', 'true');
    hat.width = 48;
    hat.height = 40;
    brand.append(hat);
  }

  const isHome = document.body.dataset.page === 'home';
  const hero = isHome ? document.querySelector('.home-hero') : null;
  let banner, dialog, decoration, chip, openTimer, previousFocus;
  const originalHeadline = hero?.querySelector('h1')?.cloneNode(true);
  const originalIntro = hero?.querySelector('.hero-copy > p')?.textContent;
  const headline = hero?.querySelector('.hero-purple');
  if (headline) {
    hero.querySelector('.hero-copy > p').textContent = 'Keep the Christmas rush running smoothly. Bring your people, rotas and everyday operations into one beautifully clear workspace.';
    decoration = document.createElement('div');
    decoration.className = 'dr-christmas-decor';
    decoration.setAttribute('aria-hidden', 'true');
    decoration.innerHTML = '<span class="dr-bauble dr-bauble-purple"></span><span class="dr-bauble dr-bauble-mint"></span><span class="dr-christmas-star">✦</span>';
    hero.prepend(decoration);
    chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'dr-christmas-chip';
    chip.innerHTML = '<span aria-hidden="true">✦</span> A little Christmas gift: 10% off Clockx';
    hero.querySelector('.hero-copy').prepend(chip);

    banner = document.createElement('section');
    banner.className = 'dr-christmas-banner wrap';
    banner.setAttribute('aria-label', 'DayRidge Christmas offer');
    banner.innerHTML = `<div class="dr-christmas-gift" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="M8 22h32v19H8zM5 15h38v9H5zM24 15v26M24 15C8 16 11 2 18 7l6 8Zm0 0C40 16 37 2 30 7l-6 8Z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg></div><div><p class="dr-christmas-eyebrow">A CHRISTMAS GIFT FOR YOUR BUSINESS</p><h2>Save 10% on your first year of Clockx.</h2><p>New annual subscriptions · Code <strong>CHRISTMAS10</strong> · Ends 31 December 2026</p></div><button class="button button-dark" type="button">View Christmas offer</button>`;
    hero.after(banner);

    dialog = document.createElement('dialog');
    dialog.className = 'dr-christmas-dialog';
    dialog.setAttribute('aria-labelledby', 'dr-christmas-title');
    dialog.setAttribute('aria-describedby', 'dr-christmas-description');
    const prices = [5, 10, 20].map(employees => {
      const quote = christmasQuote('clocking', employees, 'year');
      return `<div><dt>Up to ${employees} employees</dt><dd><s>${money(quote.originalPence)}</s><strong>${money(quote.firstYearPence)}</strong><span>for your first year</span></dd></div>`;
    }).join('');
    dialog.innerHTML = `<button type="button" class="dr-christmas-close" aria-label="Close Christmas offer" autofocus><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><div class="dr-christmas-dialog-art" aria-hidden="true"><span>✦</span><svg viewBox="0 0 48 48" fill="none"><path d="M8 22h32v19H8zM5 15h38v9H5zM24 15v26M24 15C8 16 11 2 18 7l6 8Zm0 0C40 16 37 2 30 7l-6 8Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg><span>✦</span></div><p class="dr-christmas-eyebrow">CHRISTMAS AT DAYRIDGE</p><h2 id="dr-christmas-title">A little gift.<br><span>10% off Clockx.</span></h2><p id="dr-christmas-description">Give your team a calmer Christmas. Save on the first year of a new annual Clockx subscription.</p><dl class="dr-christmas-prices">${prices}</dl><p class="dr-christmas-code">Your Christmas code <strong>CHRISTMAS10</strong></p><a class="button button-dark dr-christmas-claim" href="${enquiryURL.href}">Get the Christmas offer</a><p class="dr-christmas-how">Send us your details and we’ll arrange your discounted annual subscription.</p><p class="dr-christmas-terms">New annual Clockx subscriptions only. First year only. Excludes monthly plans, add-ons and Full Workspace. Ends 31 December 2026 at 23:59 UK time. Renews at the standard annual price. Cannot be combined with other offers.</p><button type="button" class="dr-christmas-later">Maybe later</button>`;
    document.body.append(dialog);
    let dismissed = false;
    try { dismissed = sessionStorage.getItem(storageKey) === '1'; } catch { /* Storage is optional. */ }
    const remember = () => {
      dismissed = true;
      try { sessionStorage.setItem(storageKey, '1'); } catch { /* Keep the dialog usable without storage. */ }
    };
    const open = () => {
      if (!christmasOfferActive()) { endSeason(); return; }
      if (dialog.open || typeof dialog.showModal !== 'function') return;
      clearTimeout(openTimer);
      previousFocus = document.activeElement;
      dialog.showModal();
      document.body.classList.add('dr-christmas-modal-open');
    };
    const close = () => dialog.close();
    dialog.querySelector('.dr-christmas-close').addEventListener('click', close);
    dialog.querySelector('.dr-christmas-later').addEventListener('click', close);
    dialog.querySelector('.dr-christmas-claim').addEventListener('click', event => {
      if (!christmasOfferActive()) { event.preventDefault(); endSeason(); return; }
      remember();
    });
    dialog.addEventListener('close', () => {
      remember();
      document.body.classList.remove('dr-christmas-modal-open');
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
    });
    chip.addEventListener('click', open);
    banner.querySelector('button').addEventListener('click', open);
    // A closed popup stays closed for this browsing session; the offer remains discoverable.
    openTimer = setTimeout(() => {
      if (!dismissed && !document.hidden && !document.querySelector('dialog[open]') && !document.body.classList.contains('menu-open')) open();
    }, 3500);
  }

  let expiryTimer;
  function endSeason() {
    clearTimeout(openTimer);
    clearTimeout(expiryTimer);
    if (dialog?.open) dialog.close();
    dialog?.remove();
    banner?.remove();
    decoration?.remove();
    chip?.remove();
    hat?.remove();
    document.body.classList.remove('christmas-season', 'dr-christmas-modal-open');
    if (originalHeadline && hero) {
      hero.querySelector('h1').replaceWith(originalHeadline);
      hero.querySelector('.hero-copy > p').textContent = originalIntro;
    }
    if (enquiryNote) {
      enquiryNote.textContent = 'The Christmas offer ended on 31 December 2026. Contact us for current Clockx pricing.';
      const message = contactForm.elements.namedItem('message');
      if (message.value.startsWith("I'd like to use CHRISTMAS10")) message.value = '';
    }
    document.removeEventListener('visibilitychange', checkExpiry);
  }
  function checkExpiry() {
    if (!christmasOfferActive()) { endSeason(); return; }
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(checkExpiry, Math.min(Date.parse(CHRISTMAS_OFFER.endsAt) - Date.now(), 2147483647));
  }
  document.addEventListener('visibilitychange', checkExpiry);
  checkExpiry();
}

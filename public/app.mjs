import { contactFields, validateContactField } from './contact-validation.mjs';

const $ = (selector, within = document) => within.querySelector(selector);
const $$ = (selector, within = document) => [...within.querySelectorAll(selector)];
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = cents => moneyFormat.format(cents / 100);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const drinks = [
  { id: 'espresso', name: 'Espresso', cents: 350, description: 'A double shot with dark chocolate depth and a bright orange finish.' },
  { id: 'cortado', name: 'Cortado', cents: 425, description: 'Equal parts espresso and silky steamed milk, with a mellow caramel finish.' },
  { id: 'flat-white', name: 'Flat White', cents: 475, description: 'Rich espresso folded into velvety microfoam for a smooth, full-bodied cup.' },
  { id: 'cold-brew', name: 'Cold Brew', cents: 500, description: 'Slow-steeped and served over ice, with soft cocoa notes and a clean finish.' },
  { id: 'oat-latte', name: 'Oat Latte', cents: 550, description: 'Espresso and creamy steamed oat milk with a hint of toasted sweetness.' },
  { id: 'cardamom-mocha', name: 'Cardamom Mocha', cents: 600, description: 'Dark chocolate, espresso, and steamed milk with a fragrant touch of cardamom.' }
];
const drinkImage = (drink, size = 508) => '<img src="assets/' + drink.id + '.webp" alt="" width="' + size + '" height="' + size + '" loading="lazy" decoding="async">';

$('#menu-grid').innerHTML = drinks.map(drink => [
  '<article class="menu-card">',
  '<div class="menu-img">' + drinkImage(drink) + '</div>',
  '<div class="menu-card-body">',
  '<div class="menu-card-heading"><h3>' + drink.name + '</h3><span class="price">' + money(drink.cents) + '</span></div>',
  '<p>' + drink.description + '</p>',
  '<button class="add-button" type="button" data-add="' + drink.id + '" aria-label="Add ' + drink.name + ' to cart">' + icon('plus') + ' Add to cart</button>',
  '</div></article>'
].join('')).join('');

const header = $('#site-header');
const navToggle = $('.nav-toggle');

function setNav(open) {
  header.classList.toggle('menu-open', open);
  navToggle.setAttribute('aria-expanded', String(open));
  navToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  navToggle.innerHTML = icon(open ? 'close' : 'menu');
}

const updateHeader = () => header.classList.toggle('scrolled', window.scrollY > 30);
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();
navToggle.addEventListener('click', () => setNav(!header.classList.contains('menu-open')));
document.addEventListener('click', event => {
  if (!header.classList.contains('menu-open')) return;
  if (!event.composedPath().includes(header) || event.target.closest('.primary-nav a, .brand, .cart-trigger')) {
    setNav(false);
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('menu-open')) {
    setNav(false);
    navToggle.focus();
  }
});
matchMedia('(max-width: 760px)').addEventListener('change', () => setNav(false));

if ('IntersectionObserver' in window && !reducedMotion.matches) {
  const onView = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.remove('awaiting-view');
      onView.unobserve(entry.target);
    }
  }, { threshold: 0.13 });
  for (const element of $$('.reveal')) {
    if (element.getBoundingClientRect().top < innerHeight) continue;
    element.classList.add('awaiting-view');
    onView.observe(element);
  }
}

const cartKey = 'north-ridge-cart-v1';
const quantityLimit = 999;
const cartTrigger = $('.cart-trigger');
const cartCount = $('#cart-count');
const cartDialog = $('#cart-dialog');
const cartItems = $('#cart-items');
const cartTotals = $('#cart-totals');
const orderDialog = $('#order-dialog');
const toast = $('#toast');
let storageWritable = true;
let cart = readCart() ?? {};
let toastTimer;

function readCart() {
  if (!storageWritable) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(cartKey) ?? '{}');
    return Object.fromEntries(drinks.flatMap(({ id }) => {
      const quantity = saved?.[id];
      return Number.isSafeInteger(quantity) && quantity > 0
        ? [[id, Math.min(quantity, quantityLimit)]]
        : [];
    }));
  } catch {
    return null;
  }
}

function saveCart() {
  try {
    localStorage.setItem(cartKey, JSON.stringify(cart));
  } catch {
    storageWritable = false;
  }
}

function getOrder() {
  const lines = drinks.filter(drink => cart[drink.id]).map(drink => {
    const quantity = cart[drink.id];
    return { drink, quantity, cents: drink.cents * quantity };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.cents, 0);
  const tax = Math.floor((subtotal * 8 + 50) / 100);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  return { lines, count, subtotal, tax, total: subtotal + tax };
}

function breakdown({ subtotal, tax, total }) {
  return '<div><dt>Subtotal</dt><dd>' + money(subtotal) + '</dd></div>'
    + '<div><dt>Sales tax (8%)</dt><dd>' + money(tax) + '</dd></div>'
    + '<div class="total-row"><dt>Total</dt><dd>' + money(total) + '</dd></div>';
}

function cartLine({ drink, quantity, cents }) {
  return [
    '<article class="cart-line" data-drink="' + drink.id + '">',
    drinkImage(drink, 64), '<div><h3>' + drink.name + '</h3>',
    '<div class="quantity">',
    '<button type="button" data-change="-1" aria-label="Decrease ' + drink.name + ' quantity">' + icon('minus') + '</button>',
    '<span aria-label="Quantity">' + quantity + '</span>',
    '<button type="button" data-change="1" aria-label="Increase ' + drink.name + ' quantity"' + (quantity >= quantityLimit ? ' disabled' : '') + '>' + icon('plus') + '</button>',
    '</div></div><div class="cart-line-end"><span class="price">' + money(cents) + '</span>',
    '<button class="remove-button" type="button" data-remove aria-label="Remove ' + drink.name + '">Remove</button></div></article>'
  ].join('');
}

function renderCart(restoreFocus = false) {
  const focused = restoreFocus ? document.activeElement : null;
  const line = focused?.closest('[data-drink]');
  const index = line ? $$('.cart-line', cartItems).indexOf(line) : -1;
  const order = getOrder();
  cartCount.textContent = String(order.count);
  cartTrigger.setAttribute('aria-label', 'Cart, ' + order.count + (order.count === 1 ? ' item' : ' items'));
  cartTotals.hidden = order.count === 0;
  cartItems.innerHTML = order.count
    ? order.lines.map(cartLine).join('')
    : '<div class="cart-empty">' + icon('bag') + '<h3>Your cart is empty.</h3><p>Find something you’d like to sip.</p><a class="button button-dark" data-browse href="#menu">Browse the menu ' + icon('arrow') + '</a></div>';
  $('#cart-breakdown').innerHTML = breakdown(order);

  if (line) {
    const remaining = $('.cart-line[data-drink="' + line.dataset.drink + '"]', cartItems);
    const control = focused.hasAttribute('data-remove') ? '[data-remove]' : '[data-change="' + focused.dataset.change + '"]';
    const nextLine = $$('.cart-line', cartItems)[Math.min(index, order.lines.length - 1)];
    const nextFocus = (remaining && $(control + ':not(:disabled)', remaining))
      || (remaining && $('[data-change="-1"]', remaining))
      || (nextLine && $('[data-remove]', nextLine))
      || $('[data-browse]', cartItems);
    nextFocus?.focus({ preventScroll: true });
  }
}

function changeQuantity(id, delta) {
  cart = readCart() ?? cart;
  const before = cart[id] ?? 0;
  const quantity = delta === null ? 0 : Math.max(0, Math.min(quantityLimit, before + delta));
  if (quantity) cart[id] = quantity;
  else delete cart[id];
  saveCart();
  renderCart(cartDialog.open);
  return quantity - before;
}

function notifyAdd(text) {
  $('#toast-text').textContent = text;
  $('#cart-announcement').textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (!toast.contains(document.activeElement)) toast.hidden = true;
  }, 3700);
}

function openCart() {
  toast.hidden = true;
  renderCart();
  cartDialog.showModal();
}

function closeCart(onClose) {
  if (cartDialog.classList.contains('closing')) return;
  if (reducedMotion.matches) {
    cartDialog.close();
    onClose?.();
    return;
  }
  cartDialog.classList.add('closing');
  const fallback = setTimeout(finish, 270);
  cartDialog.addEventListener('animationend', onAnimation);

  function onAnimation(event) {
    if (event.target === cartDialog && event.animationName === 'drawer-out') finish();
  }

  function finish() {
    clearTimeout(fallback);
    cartDialog.removeEventListener('animationend', onAnimation);
    cartDialog.close();
    cartDialog.classList.remove('closing');
    onClose?.();
  }
}

renderCart();
window.addEventListener('storage', event => {
  if (event.key !== cartKey && event.key !== null) return;
  cart = readCart() ?? {};
  renderCart(cartDialog.open);
});
document.addEventListener('click', event => {
  const add = event.target.closest('[data-add]');
  if (!add) return;
  const drink = drinks.find(item => item.id === add.dataset.add);
  if (!drink) return;
  const added = changeQuantity(drink.id, 1);
  notifyAdd(added ? drink.name + ' added to cart.' : 'You’ve reached the quantity limit for ' + drink.name + '.');
});
cartTrigger.addEventListener('click', openCart);
$('#toast-cart').addEventListener('click', () => {
  cartTrigger.focus({ preventScroll: true });
  openCart();
});
toast.addEventListener('focusout', event => {
  if (!toast.contains(event.relatedTarget)) {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2500);
  }
});
$('.close-dialog', cartDialog).addEventListener('click', () => closeCart());
cartDialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeCart();
});
cartDialog.addEventListener('click', event => {
  if (event.target === cartDialog) closeCart();
});
cartItems.addEventListener('click', event => {
  if (event.target.closest('[data-browse]')) {
    event.preventDefault();
    closeCart(() => {
      const menuHeading = $('#menu-heading');
      menuHeading.setAttribute('tabindex', '-1');
      if (location.hash !== '#menu') history.pushState(null, '', '#menu');
      $('#menu').scrollIntoView();
      menuHeading.focus({ preventScroll: true });
    });
    return;
  }
  const control = event.target.closest('[data-change], [data-remove]');
  if (!control) return;
  const id = control.closest('[data-drink]').dataset.drink;
  changeQuantity(id, control.hasAttribute('data-remove') ? null : Number(control.dataset.change));
});

$('#checkout').addEventListener('click', () => {
  if (cartDialog.classList.contains('closing')) return;
  cart = readCart() ?? cart;
  const order = getOrder();
  if (!order.count) {
    renderCart();
    return;
  }
  const token = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(7, '0');
  $('#order-number').textContent = 'Order #NR-' + token;
  $('#order-summary').innerHTML = '<ul>' + order.lines.map(line =>
    '<li><span>' + line.quantity + ' × ' + line.drink.name + '</span><span>'
    + money(line.cents) + '</span></li>').join('') + '</ul><dl>' + breakdown(order) + '</dl>';
  cart = {};
  saveCart();
  renderCart();
  closeCart(() => {
    cartTrigger.focus({ preventScroll: true });
    orderDialog.showModal();
    $('#order-title').focus({ preventScroll: true });
  });
});
for (const control of $$('.close-dialog, .order-done', orderDialog)) {
  control.addEventListener('click', () => orderDialog.close());
}
orderDialog.addEventListener('click', event => {
  if (event.target === orderDialog) orderDialog.close();
});

const questions = [
  { prompt: 'How do you like your coffee?', options: [
    { label: 'Hot and comforting', scores: [2, 2, 2, 0, 2, 2] },
    { label: 'Cold and refreshing', scores: [0, 0, 0, 15, 0, 0] },
    { label: 'Either sounds good', scores: [0, 0, 0, 1, 0, 0] }
  ] },
  { prompt: 'Which flavor sounds best?', options: [
    { label: 'Bold and coffee-forward', scores: [5, 4, 2, 3, 1, 0] },
    { label: 'Smooth and balanced', scores: [1, 3, 5, 3, 4, 1] },
    { label: 'Chocolatey and cozy', scores: [0, 0, 1, 1, 2, 7] }
  ] },
  { prompt: 'How do you take your milk?', options: [
    { label: 'Without milk', scores: [8, 0, 0, 6, 0, 0] },
    { label: 'With dairy milk', scores: [0, 3, 3, 0, 0, 3] },
    { label: 'With oat milk', scores: [0, 0, 0, 0, 9, 0] }
  ] }
];
const answers = [];
const quizBody = $('#quiz-body');

function renderQuiz(focusHeading = false) {
  const step = answers.length;
  const completed = step === questions.length;
  $('#quiz-step').textContent = completed ? 'Your coffee match' : 'Question ' + (step + 1) + ' of ' + questions.length;
  $$('#quiz-progress i').forEach((bar, index) => bar.classList.toggle('filled', index <= step));
  if (completed) {
    const score = drinks.map((_, index) => answers.reduce((sum, answer, question) => sum + questions[question].options[answer].scores[index], 0));
    const drink = drinks[score.indexOf(Math.max(...score))];
    quizBody.innerHTML = '<div class="quiz-enter"><div class="quiz-result"><div>'
      + '<h3 tabindex="-1">' + drink.name + '</h3><p>' + drink.description + '</p>'
      + '<button class="button button-dark" type="button" data-add="' + drink.id + '">' + icon('plus') + ' Add to cart · ' + money(drink.cents) + '</button>'
      + '</div>' + drinkImage(drink) + '</div><button type="button" class="quiz-reset" data-quiz-reset>Retake the quiz</button></div>';
  } else {
    const question = questions[step];
    quizBody.innerHTML = '<div class="quiz-enter"><h3 class="quiz-question" tabindex="-1">' + question.prompt + '</h3>'
      + '<div class="quiz-choices">' + question.options.map((option, index) =>
        '<button class="quiz-choice" type="button" data-answer="' + index + '">' + option.label + icon('arrow') + '</button>'
      ).join('') + '</div>'
      + (step ? '<button class="quiz-back" type="button" data-quiz-back>Back</button>' : '') + '</div>';
  }
  if (focusHeading) $('h3', quizBody).focus({ preventScroll: true });
}

renderQuiz();
quizBody.addEventListener('click', event => {
  const answer = event.target.closest('[data-answer]');
  if (answer) answers.push(Number(answer.dataset.answer));
  else if (event.target.closest('[data-quiz-back]')) answers.pop();
  else if (event.target.closest('[data-quiz-reset]')) answers.length = 0;
  else return;
  renderQuiz(true);
});

const portlandClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', hourCycle: 'h23', weekday: 'short', hour: '2-digit', minute: '2-digit'
});
const openBadge = $('#open-badge');

function updateHours() {
  const { weekday, hour, minute } = Object.fromEntries(portlandClock.formatToParts(new Date()).map(part => [part.type, part.value]));
  const weekend = weekday === 'Sat' || weekday === 'Sun';
  const minutes = Number(hour) * 60 + Number(minute);
  const opened = minutes >= (weekend ? 450 : 390) && minutes < (weekend ? 1020 : 1080);
  const label = opened ? 'Open now' : 'Closed';
  if (openBadge.textContent !== label) {
    openBadge.textContent = label;
    openBadge.classList.toggle('is-open', opened);
  }
  openBadge.hidden = false;
}

updateHours();
setInterval(updateHours, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateHours(); });
$('#year').textContent = new Date().getFullYear();

const form = $('#contact-form');
const formError = $('#form-error');
const formSuccess = $('#form-success');
const sendButton = $('button[type="submit"]', form);
const touched = new Set();

function showFieldError(field, error) {
  const input = form.elements.namedItem(field);
  if (error) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  $('#' + field + '-error').textContent = error;
  return !error;
}

for (const field of contactFields) {
  const input = form.elements.namedItem(field);
  input.addEventListener('blur', () => {
    touched.add(field);
    showFieldError(field, validateContactField(field, input.value));
  });
  input.addEventListener('input', () => {
    if (touched.has(field)) showFieldError(field, validateContactField(field, input.value));
  });
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (sendButton.disabled) return;
  formError.hidden = true;
  const values = Object.fromEntries(new FormData(form));
  const invalid = contactFields.filter(field => {
    touched.add(field);
    return !showFieldError(field, validateContactField(field, values[field]));
  });
  if (invalid.length) {
    form.elements.namedItem(invalid[0]).focus();
    return;
  }

  sendButton.disabled = true;
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
      signal: AbortSignal.timeout(12000)
    });
    if (response.status === 422) {
      const { errors } = await response.json();
      contactFields.forEach(field => showFieldError(field, errors[field] ?? ''));
      const firstInvalid = contactFields.find(field => errors[field]);
      if (firstInvalid) form.elements.namedItem(firstInvalid).focus();
      return;
    }
    if (!response.ok) throw new Error('Contact request failed');
    form.reset();
    touched.clear();
    form.hidden = true;
    formSuccess.hidden = false;
    $('h3', formSuccess).focus({ preventScroll: true });
  } catch {
    formError.textContent = 'Your message couldn’t be sent. Please try again.';
    formError.hidden = false;
  } finally {
    sendButton.disabled = false;
  }
});

$('#send-another').addEventListener('click', () => {
  formSuccess.hidden = true;
  form.hidden = false;
  form.elements.namedItem('name').focus();
});

function animateSteam() {
  const canvas = $('#steam');
  const context = canvas.getContext('2d');
  if (!context) return;
  let width;
  let height;
  let frame = 0;
  let visible = true;

  function resize() {
    const box = canvas.getBoundingClientRect();
    width = box.width;
    height = box.height;
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function draw(timestamp) {
    context.clearRect(0, 0, width, height);
    const mobile = width <= 760;
    const sourceX = width * (mobile ? .55 : .73);
    const sourceY = mobile ? height - Math.max(width, 500) * .63 : height * .28;
    for (let plume = 0; plume < 9; plume++) {
      const phase = (timestamp * .000115 + plume / 9) % 1;
      const opacity = Math.sin(phase * Math.PI) * .13;
      const rise = Math.min(240, height * .28);
      const x = sourceX + Math.sin(plume * 1.9) * 32 + phase * 45;
      const y = sourceY - phase * rise;
      const wave = Math.sin(phase * 9 + plume) * (22 + phase * 18);
      const gradient = context.createLinearGradient(x, y, x + 23, y - 80);
      gradient.addColorStop(0, 'transparent');
      gradient.addColorStop(.43, 'rgba(245,218,192,' + opacity + ')');
      gradient.addColorStop(1, 'transparent');
      context.strokeStyle = gradient;
      context.lineWidth = 5 + phase * 20;
      context.lineCap = 'round';
      context.filter = 'blur(' + (3 + phase * 6) + 'px)';
      context.beginPath();
      context.moveTo(x, y);
      context.bezierCurveTo(x - 14, y - 25, x + wave, y - 50, x + 20 + wave, y - 85);
      context.stroke();
    }
    frame = requestAnimationFrame(draw);
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (visible && !document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(draw);
    else context.clearRect(0, 0, width, height);
  }

  resize();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', sync);
  sync();
}

animateSteam();

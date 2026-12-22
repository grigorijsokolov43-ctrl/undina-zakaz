const supabaseClient = window.supabase.createClient(
  window.UNDINA_SUPABASE_URL,
  window.UNDINA_SUPABASE_KEY
);

const $ = id => document.getElementById(id);

const money = n =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
    .format(Number(n) || 0) + ' ₽';

const safe = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const storeSlug = new URLSearchParams(location.search).get('store');

let store = null;
let products = [];
let categories = [];
let activeCategory = '';
let cart = {};
let currentUser = null;
let customer = null;
let loading = false;

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 3000);
}

function showAuth(message = '') {
  $('auth-screen').hidden = false;
  $('storefront').hidden = true;
  $('open-cart').hidden = true;
  $('account-header').hidden = true;
  $('auth-message').textContent = message;
}

function showStorefront() {
  $('auth-screen').hidden = true;
  $('storefront').hidden = false;
  $('open-cart').hidden = false;
  $('account-header').hidden = !currentUser;

  $('account-name').textContent = customer.full_name;
  $('profile-name').textContent = customer.full_name;
  $('profile-organization').textContent =
    customer.organization_name;
  $('profile-phone').textContent = customer.phone;
  $('welcome-text').textContent =
    'Добро пожаловать, ' + customer.full_name + '!';
}

$('login-tab').onclick = () => {
  $('login-form').hidden = false;
  $('register-form').hidden = true;
  $('login-tab').classList.add('active');
  $('register-tab').classList.remove('active');
  $('auth-message').textContent = '';
};

$('register-tab').onclick = () => {
  $('login-form').hidden = true;
  $('register-form').hidden = false;
  $('login-tab').classList.remove('active');
  $('register-tab').classList.add('active');
  $('auth-message').textContent = '';
};

async function registerProfile(user) {
  const meta = user.user_metadata || {};

  if (!meta.full_name || !meta.phone || !meta.organization_name) {
    throw new Error(
      'Профиль не найден. Выйдите и зарегистрируйтесь заново.'
    );
  }

  const { data, error } = await supabaseClient.rpc(
    'register_customer',
    {
      p_store_slug: storeSlug,
      p_full_name: meta.full_name,
      p_phone: meta.phone,
      p_organization_name: meta.organization_name,
      p_inn: meta.inn || null
    }
  );

  if (error) throw error;
  return data;
}

async function loadCustomer(user) {
  if (!storeSlug) {
    throw new Error('В ссылке не указан магазин.');
  }

  const { data: storeInfo, error: storeError } =
    await supabaseClient.rpc('get_store_info', {
      p_store_slug: storeSlug
    });

  if (storeError) throw storeError;
  if (!storeInfo) throw new Error('Магазин не найден.');

  store = storeInfo;

  let { data: profile, error } = await supabaseClient
    .from('customers')
    .select('*')
    .eq('id', user.id)
    .eq('store_id', store.id)
    .maybeSingle();

  if (error) throw error;

  if (!profile) {
    profile = await registerProfile(user);
  }

  customer = profile;
  currentUser = user;

  showStorefront();
  await loadCatalog();
  await loadHistory();
}

async function loadCatalog() {
  $('catalog-count').textContent = 'Загружаем каталог…';

  const { data, error } = await supabaseClient.rpc(
    'get_store_catalog',
    { p_store_slug: storeSlug }
  );

  if (error) throw error;

  if (!data || !data.store) {
    throw new Error('Не удалось получить каталог.');
  }

  store = data.store;
  products = Array.isArray(data.products) ? data.products : [];
  categories = Array.isArray(data.categories) ? data.categories : [];
  renderCategoryFilter();
  renderCatalog();
  renderCart();
}

function renderCategoryFilter() {
  const select = $('category-filter');
  if (!select) return;
  select.innerHTML = '<option value="">Все категории</option>' + categories.map(c => `<option value="${c.id}">${safe(c.name)}</option>`).join('');
  select.value = activeCategory;
}

function renderCatalog() {
  const q = $('search').value.trim().toLowerCase();

  const list = products.filter(p =>
    p.name.toLowerCase().includes(q) && (!activeCategory || p.category_id === activeCategory)
  );

  $('catalog-count').textContent =
    products.length + ' позиций в каталоге';

  $('catalog').innerHTML = list.length

? list.map(p => `
      <article class="product">
        <div class="product-icon">📦  </div>
        <h3>${safe(p.name)}</h3>
        <div class="unit">${safe(p.category_name || 'Без категории')} · цена за ${safe(p.unit || 'шт.')}</div>
        <div class="product-bottom">
          <div class="price">${money(p.price)}</div>
          <button class="add-btn" data-add="${p.id}">
            ＋ В корзину
          </button>
        </div>
      </article>
    `).join('')
    : '<div class="empty"><b>Товары не найдены</b></div>';
}

function cartItems() {
  return Object.entries(cart)
    .map(([id, qty]) => ({
      product: products.find(p => p.id === id),
      qty
    }))
    .filter(x => x.product && x.qty > 0);
}

function cartTotal() {
  return cartItems().reduce(
    (sum, x) => sum + Number(x.product.price) * x.qty,
    0
  );
}

function renderCart() {
  const items = cartItems();
  const count = items.reduce((sum, x) => sum + x.qty, 0);

  $('cart-count').textContent = count;
  $('cart-sum').textContent = money(cartTotal());
  $('dialog-sum').textContent = money(cartTotal());

  $('cart-lines').innerHTML = items.length
    ? items.map(x => `
      <div class="cart-line">
        <div>
          <b>${safe(x.product.name)}</b>
          <small>
            ${money(x.product.price)} / ${safe(x.product.unit || 'шт.')}
            · ${money(x.product.price * x.qty)}
          </small>
        </div>
        <div class="qty">
          <button data-minus="${x.product.id}">−</button>
          <b>${x.qty}</b>
          <button data-plus="${x.product.id}">+</button>
        </div>
      </div>
    `).join('')
    : '<div class="empty"><b>Корзина пуста</b>Добавьте товары из каталога.</div>';
}

async function loadHistory() {
  const { data, error } = await supabaseClient
    .from('orders')
    .select('id,created_at,status,total,order_items(product_name,quantity,price,subtotal)')
    .eq('customer_id', currentUser.id)
    .order('created_at', { ascending: false });

  if (error) throw error;

  $('order-history').innerHTML = data.length
    ? data.map(o => `
      <article class="history-card">
        <b>Заказ №${safe(o.id.slice(0, 8))}</b>
        <span>${new Date(o.created_at).toLocaleString('ru-RU')}</span>
        <span>Статус: ${safe(o.status)}</span>
        <div>
          ${(o.order_items || []).map(i =>
            `${safe(i.product_name)} × ${i.quantity}`
          ).join(' · ')}
        </div>
        <strong>${money(o.total)}</strong>
      </article>
    `).join('')
    : '<div class="empty"><b>Заказов пока нет</b>Здесь появится история ваших покупок.</div>';
}

$('login-form').onsubmit = async e => {
  e.preventDefault();

  if (loading) return;
  loading = true;

  const form = new FormData(e.target);
  const button = e.target.querySelector('[type="submit"]');

  button.disabled = true;
  button.textContent = 'Входим…';

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email: form.get('email').trim(),
        password: form.get('password')
      });

    if (error) throw error;

    await loadCustomer(data.user);
    toast('Вы вошли в аккаунт');
  } catch (err) {
    showAuth(err.message || 'Ошибка входа');
  } finally {
    loading = false;
    button.disabled = false;
    button.textContent = 'Войти';
  }
};

$('register-form').onsubmit = async e => {
  e.preventDefault();

  if (loading) return;
  loading = true;

  const form = new FormData(e.target);
  const button = e.target.querySelector('[type="submit"]');

  button.disabled = true;
  button.textContent = 'Регистрируем…';

  const profile = {
    full_name: String(form.get('full_name')).trim(),
    phone: String(form.get('phone')).trim(),
    organization_name: String(form.get('organization_name')).trim(),
    inn: String(form.get('inn') || '').trim()
  };

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email: String(form.get('email')).trim(),
      password: form.get('password'),
      options: {
        data: profile

}
    });

    if (error) throw error;

    if (data.session && data.user) {
      await loadCustomer(data.user);
      toast('Регистрация завершена');
    } else {
      showAuth(
        'Аккаунт создан. Подтвердите почту по ссылке из письма, затем войдите. Профиль будет создан автоматически.'
      );
      $('login-tab').click();
    }
  } catch (err) {
    showAuth(err.message || 'Ошибка регистрации');
  } finally {
    loading = false;
    button.disabled = false;
    button.textContent = 'Зарегистрироваться';
  }
};

$('logout-btn').onclick = async () => {
  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    toast(error.message);
    return;
  }

  cart = {};
  customer = null;
  currentUser = null;
  products = [];

  showAuth('Вы вышли из аккаунта.');
};

$('catalog').addEventListener('click', e => {
  const b = e.target.closest('[data-add]');
  if (!b) return;

  const id = b.dataset.add;
  cart[id] = (cart[id] || 0) + 1;

  renderCart();
  replay($('open-cart'), 'is-bumping');
  replay(b, 'is-added');
  toast('Товар добавлен в корзину');
});

$('cart-lines').addEventListener('click', e => {
  const plus = e.target.closest('[data-plus]');
  const minus = e.target.closest('[data-minus]');

  if (plus) {
    const id = plus.dataset.plus;
    cart[id] = (cart[id] || 0) + 1;
  }

  if (minus) {
    const id = minus.dataset.minus;
    cart[id] = (cart[id] || 0) - 1;

    if (cart[id] <= 0) delete cart[id];
  }

  renderCart();
  if (plus || minus) replay($('open-cart'), 'is-bumping');
});

$('search').addEventListener('input', renderCatalog);
$('category-filter')?.addEventListener('change', e => { activeCategory = e.target.value; renderCatalog(); });

$('open-cart').onclick = () => $('cart-dialog').showModal();
$('close-cart').onclick = () => $('cart-dialog').close();

$('checkout-form').onsubmit = async e => {
  e.preventDefault();

  const items = cartItems();

  if (!items.length) {
    toast('Корзина пуста');
    return;
  }

  const button = e.target.querySelector('[type="submit"]');

  button.disabled = true;
  button.textContent = 'Отправляем…';

  try {
    const payload = items.map(x => ({
      product_id: x.product.id,
      quantity: x.qty
    }));

    const { data, error } = await supabaseClient.rpc(
      'place_order',
      {
        p_store_slug: store.slug,
        p_customer_name: customer.full_name,
        p_customer_phone: customer.phone,
        p_comment: new FormData(e.target).get('comment') || '',
        p_items: payload
      }
    );

    if (error) throw error;

    cart = {};
    renderCart();
    $('cart-dialog').close();
    e.target.reset();

    toast('Заказ отправлен! Номер: ' + String(data).slice(0, 8));

    await loadHistory();
  } catch (err) {
    console.error(err);
    toast('Не удалось отправить заказ: ' + err.message);
  } finally {
    button.disabled = false;
    button.textContent = 'Отправить заказ';
  }
};

async function startPreview() {
  let data;
  try { data = JSON.parse(sessionStorage.getItem('undina_preview_data') || 'null'); }
  catch { data = null; }

  const cachedPreviewIsValid = data && data.store && Array.isArray(data.products) &&
    (!storeSlug || !data.store.slug || data.store.slug === storeSlug);

  if (!cachedPreviewIsValid) {
    if (!storeSlug) {
      throw new Error('В ссылке не указан магазин. Открой предпросмотр из CRM или используй ссылку магазина.');
    }
    $('auth-message').textContent = 'Загружаем каталог магазина…';
    const { data: publicCatalog, error } = await supabaseClient.rpc(
      'get_public_store_catalog',
      { p_store_slug: storeSlug }
    );
    if (error) {
      throw new Error('Не удалось загрузить каталог: ' + error.message);
    }
    if (!publicCatalog || !publicCatalog.store) {
      throw new Error('Магазин не найден или публичный каталог пока недоступен.');
    }
    data = publicCatalog;
  }

  store = data.store;
  products = Array.isArray(data.products) ? data.products : [];
  categories = Array.isArray(data.categories) ? data.categories : [];
  customer = { full_name: 'Гостевой просмотр', organization_name: 'Демонстрационный режим', phone: 'Без авторизации' };
  currentUser = null;
  showStorefront();
  $('account-name').textContent = 'Гостевой просмотр';
  $('profile-name').textContent = 'Гостевой просмотр';
  $('profile-organization').textContent = 'Демонстрационный режим';
  $('profile-phone').textContent = 'Без авторизации';
  $('logout-btn').hidden = true;
  const accountLabel = $('storefront').querySelector('.account-card .eyebrow');
  if (accountLabel) accountLabel.textContent = 'РЕЖИМ ПРОСМОТРА';
  $('welcome-text').textContent = 'Так каталог выглядит глазами покупателя. Заказы и личный кабинет доступны после входа.';
  $('order-history').innerHTML = '<div class="empty"><b>Гостевой просмотр</b>История заказов доступна только авторизованным клиентам.</div>';
  $('checkout-form').onsubmit = e => { e.preventDefault(); toast('Чтобы оформить заказ, войдите или зарегистрируйтесь.'); };
  const submit = $('checkout-form').querySelector('[type="submit"]');
  submit.disabled = true;
  submit.textContent = 'Войдите для заказа';
  $('checkout-form').querySelector('.notice').textContent = 'В гостевом режиме можно посмотреть каталог и собрать корзину. Для отправки заказа потребуется аккаунт.';
  $('storefront').insertAdjacentHTML('afterbegin', '<div class="guest-preview-banner" style="margin:0 0 18px;padding:13px 16px;border:1px solid #bda16e;border-radius:12px;background:#bda16e18;color:inherit;font-size:13px">◉ <b>Гостевой просмотр</b> · показаны обычные цены, персональные скидки не применены. Для заказа потребуется авторизация.</div>');
  renderCategoryFilter();
  renderCatalog();
  renderCart();
}

async function start() {
  if (new URLSearchParams(location.search).get('preview') === '1') {
    try {
      await startPreview();
    } catch (err) {
      console.error('Undina guest preview failed:', err);
      showAuth('Не удалось открыть предпросмотр каталога. ' + (err?.message || 'Проверь подключение и повтори попытку.'));
    }
    return;
  }
  if (!storeSlug) {
    showAuth('В ссылке не указан магазин.');
    return;
  }

  const { data, error } = await supabaseClient.auth.getSession();

  if (error) {
    showAuth(error.message);
    return;
  }

  if (!data.session) {
    showAuth();
    return;
  }

  try {
    await loadCustomer(data.session.user);
  } catch (err) {
    console.error(err);
    showAuth(err.message || 'Не удалось открыть магазин.');
  }
}

supabaseClient.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') {
    cart = {};
    customer = null;
    currentUser = null;
    showAuth('Вы вышли из аккаунта.');
  }
});

start();





const supabaseClient = window.supabase.createClient(window.UNDINA_SUPABASE_URL, window.UNDINA_SUPABASE_KEY);
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(Number(n)||0)+' ₽';
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let store=null,products=[],cart={};
const storeSlug=new URLSearchParams(location.search).get('store');
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2600)}
function cartItems(){return Object.entries(cart).map(([id,qty])=>({product:products.find(p=>p.id===id),qty})).filter(x=>x.product&&x.qty>0)}
function cartTotal(){return cartItems().reduce((s,x)=>s+Number(x.product.price)*x.qty,0)}
function renderCatalog(){
 const q=$('search').value.trim().toLowerCase();
 const list=products.filter(p=>!q||p.name.toLowerCase().includes(q));
 $('catalog-count').textContent=products.length?products.length+' позиций в каталоге':'Каталог пока пуст';
 $('catalog').innerHTML=list.length?list.map(p=>`<article class="product"><div class="product-icon">📦</div><h3>${safe(p.name)}</h3><div class="unit">Цена за ${safe(p.unit||'шт.')}</div><div class="product-bottom"><div class="price">${money(p.price)}</div><button class="add-btn" data-add="${p.id}">＋ В корзину</button></div></article>`).join(''):'<div class="empty"><b>'+(products.length?'Ничего не найдено':'Каталог пока пуст')+'</b>'+(products.length?'Попробуйте изменить поисковый запрос.':'Магазин ещё не добавил товары.')+'</div>';
}
function renderCart(){
 const items=cartItems(),count=items.reduce((s,x)=>s+x.qty,0);
 $('cart-count').textContent=count;$('cart-sum').textContent=money(cartTotal());$('dialog-sum').textContent=money(cartTotal());
 $('cart-lines').innerHTML=items.length?items.map(x=>`<div class="cart-line"><div><b>${safe(x.product.name)}</b><small>${money(x.product.price)} / ${safe(x.product.unit||'шт.')} · ${money(x.product.price*x.qty)}</small></div><div class="qty"><button data-minus="${x.product.id}">−</button><b>${x.qty}</b><button data-plus="${x.product.id}">+</button></div></div>`).join(''):'<div class="empty"><b>Корзина пока пустая</b>Добавьте товары из каталога.</div>';
}
$('catalog').addEventListener('click',e=>{const b=e.target.closest('[data-add]');if(!b)return;const id=b.dataset.add;cart[id]=(cart[id]||0)+1;renderCart();toast('Товар добавлен в корзину')});
$('cart-lines').addEventListener('click',e=>{const plus=e.target.closest('[data-plus]'),minus=e.target.closest('[data-minus]');if(plus){const id=plus.dataset.plus;cart[id]=(cart[id]||0)+1}if(minus){const id=minus.dataset.minus;cart[id]=(cart[id]||0)-1;if(cart[id]<=0)delete cart[id]}renderCart()});
$('search').addEventListener('input',renderCatalog);
$('open-cart').onclick=()=>$('cart-dialog').showModal();
$('close-cart').onclick=()=>$('cart-dialog').close();
$('checkout-form').addEventListener('submit',async e=>{
 e.preventDefault();const items=cartItems();if(!items.length){toast('Сначала добавьте товары в корзину');return}
 const f=new FormData(e.target),name=String(f.get('name')||'').trim(),phone=String(f.get('phone')||'').trim(),comment=String(f.get('comment')||'').trim();
 if(!name||!phone)return;
 const button=e.target.querySelector('[type="submit"]');button.disabled=true;button.textContent='Отправляем…';
 try{
  const payload=items.map(x=>({product_id:x.product.id,quantity:x.qty}));
  const {data,error}=await supabaseClient.rpc('place_order',{p_store_slug:store.slug,p_customer_name:name,p_customer_phone:phone,p_comment:comment,p_items:payload});
  if(error)throw error;
  cart={};renderCart();$('cart-dialog').close();e.target.reset();toast('Заказ отправлен! Номер: '+String(data).slice(0,8));
 }catch(err){console.error(err);toast('Не удалось отправить заказ: '+(err.message||'ошибка сервера'))}
 finally{button.disabled=false;button.textContent='Отправить заказ'}
});
async function start(){
 if(!storeSlug){$('catalog-count').textContent='Не указана ссылка магазина';$('catalog').innerHTML='<div class="empty"><b>Откройте ссылку магазина</b>В адресе страницы должен быть указан магазин.</div>';return}
 $('catalog-count').textContent='Загружаем каталог…';
 try {
  const {data,error}=await supabaseClient.rpc('get_store_catalog',{p_store_slug:storeSlug});
  if(error) throw error;
  if(!data || !data.store){
   console.error('Ответ get_store_catalog:',data);
   $('catalog-count').textContent='Каталог не найден';
   $('catalog').innerHTML='<div class="empty"><b>Сервер не вернул данные магазина</b>Проверьте настройки каталога.</div>';
   return;
  }
  store=data.store;products=Array.isArray(data.products)?data.products:[];
 } catch(err) {
  console.error('Ошибка загрузки каталога:',err);
  const reason=[err.code,err.message,err.details,err.hint].filter(Boolean).join(' · ');
  $('catalog-count').textContent='Ошибка загрузки каталога';
  $('catalog').innerHTML='<div class="empty"><b>Не удалось загрузить каталог</b><span>'+safe(reason||'Неизвестная ошибка')+'</span></div>';
  return;
 }
 document.title='Заказ товаров · '+store.name;
 document.querySelector('.intro h1').innerHTML='Выберите товары<br><em>для вашего заказа</em>';
 renderCatalog();renderCart();
}
start();

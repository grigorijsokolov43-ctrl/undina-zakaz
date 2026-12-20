const KEY='undina-zakaz-v1';
const seed={clients:[],products:[],orders:[]};
let db=load();
function load(){try{return {...seed,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{return {...seed}}}
function save(){localStorage.setItem(KEY,JSON.stringify(db));render()}
const $=id=>document.getElementById(id);
function money(n){return new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n||0)+' ₽'}
function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function switchView(name){document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));$('view-'+name).classList.remove('hidden');document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.view===name));$('page-title').textContent={orders:'Входящие заказы',clients:'Клиенты',products:'Каталог товаров'}[name];$('header-action').classList.toggle('hidden',name!=='orders')}
document.querySelectorAll('.nav-btn').forEach(b=>b.addEventListener('click',()=>switchView(b.dataset.view)));
function render(){
 const total=db.orders.reduce((s,o)=>s+o.total,0);
 $('stat-total').textContent=db.orders.length;$('stat-new').textContent=db.orders.filter(o=>o.status==='Новый').length;$('stat-sum').textContent=money(total);$('nav-count').textContent=db.orders.length;
 $('orders-list').innerHTML=db.orders.length?db.orders.slice().reverse().map(o=>`<article class="order-card"><div class="order-top"><div><div class="order-name">${escapeHtml(o.client)}</div><div class="muted">Заказ №${o.id} · ${o.date}</div></div><span class="status">${escapeHtml(o.status)}</span></div><div class="muted">${o.items.map(i=>escapeHtml(i.name)+' × '+i.qty).join(' · ')}</div><div class="order-meta"><b>${money(o.total)}</b><button class="secondary" onclick="copyOrder('${o.id}')">Копировать для MAX</button></div></article>`).join(''):'<div class="empty"><b>Пока заказов нет</b>Создай первый заказ, и он появится здесь.</div>';
 $('clients-list').innerHTML=db.clients.length?db.clients.map(c=>`<div class="simple-card"><div><b>${escapeHtml(c.name)}</b><div class="muted">${escapeHtml(c.phone||'Телефон не указан')}</div></div><span class="muted">${db.orders.filter(o=>o.client===c.name).length} заказов</span></div>`).join(''):'<div class="empty"><b>Клиентов пока нет</b>Добавь первого клиента.</div>';
 $('products-list').innerHTML=db.products.length?db.products.map(p=>`<article class="product-card"><strong>${escapeHtml(p.name)}</strong><div class="muted">${escapeHtml(p.unit)}</div><div class="price">${money(p.price)}</div></article>`).join(''):'<div class="empty"><b>Каталог пуст</b>Добавь товары, чтобы собирать заказы.</div>';
}
const modal=$('modal'),fields=$('modal-fields');
function openModal(title,html,handler){$('modal-title').textContent=title;fields.innerHTML=html;modal.showModal();$('modal-form').onsubmit=e=>{e.preventDefault();handler(new FormData(e.target));modal.close()}}
function input(name,label,placeholder='',type='text'){return `<div class="field"><label>${label}</label><input name="${name}" type="${type}" placeholder="${placeholder}" required></div>`}
$('modal-close').onclick=$('modal-cancel').onclick=()=>modal.close();
function addClient(){openModal('Новый клиент',input('name','Название клиента','Например, Кафе Волна')+input('phone','Телефон','+7...'),f=>{db.clients.push({name:f.get('name').trim(),phone:f.get('phone').trim()});save()})}
function addProduct(){openModal('Новый товар',input('name','Название товара','Например, Филе цыплёнка')+input('unit','Единица измерения','кг')+input('price','Цена за единицу','0','number'),f=>{db.products.push({name:f.get('name').trim(),unit:f.get('unit').trim()||'шт.',price:Number(f.get('price'))||0});save()})}
function addOrder(){
 if(!db.clients.length||!db.products.length){alert('Сначала добавь хотя бы одного клиента и один товар.');return}
 const clientOptions=db.clients.map(c=>`<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
 const productOptions=db.products.map((p,i)=>`<option value="${i}">${escapeHtml(p.name)} · ${money(p.price)}/${escapeHtml(p.unit)}</option>`).join('');
 const row=()=>`<div class="cart-row"><div class="field"><label>Товар</label><select name="product[]" required>${productOptions}</select></div><div class="field"><label>Количество</label><input name="qty[]" type="number" min="0.01" step="any" value="1" required></div><button type="button" class="secondary remove-row">×</button></div>`;
 openModal('Новый заказ',`<div class="field"><label>Клиент</label><select name="client">${clientOptions}</select></div><div id="cart-rows">${row()}</div><button type="button" class="secondary" id="add-cart-row">＋ Добавить товар</button><div class="cart-total">Итого: <strong id="cart-total-value">0 ₽</strong></div>`,f=>{
  const productIds=f.getAll('product[]'), quantities=f.getAll('qty[]');
  const items=productIds.map((id,i)=>{const p=db.products[Number(id)],qty=Number(quantities[i]);return p&&qty>0?{name:p.name,qty,unit:p.unit,price:p.price}:null}).filter(Boolean);
  if(!items.length){alert('Добавь хотя бы один товар с количеством больше нуля.');return}
  const id=String(Date.now()).slice(-7),total=items.reduce((sum,item)=>sum+item.price*item.qty,0);
  db.orders.push({id,client:f.get('client'),date:new Date().toLocaleString('ru-RU'),items,total,status:'Новый'});save()
 });
 const rows=$('cart-rows');
 const updateTotal=()=>{let total=0;rows.querySelectorAll('.cart-row').forEach(r=>{const p=db.products[Number(r.querySelector('[name="product[]"]').value)],q=Number(r.querySelector('[name="qty[]"]').value);if(p&&q>0)total+=p.price*q});$('cart-total-value').textContent=money(total)};
 rows.addEventListener('change',updateTotal);rows.addEventListener('input',updateTotal);
 rows.addEventListener('click',e=>{if(e.target.classList.contains('remove-row')){if(rows.querySelectorAll('.cart-row').length>1)e.target.closest('.cart-row').remove();updateTotal()}});
 $('add-cart-row').onclick=()=>{rows.insertAdjacentHTML('beforeend',row());updateTotal()};
 updateTotal();
}
$('header-action').onclick=addOrder;$('add-client').onclick=addClient;$('add-product').onclick=addProduct;
window.copyOrder=id=>{let o=db.orders.find(x=>x.id===id);if(!o)return;let t=`ЗАКАЗ №${o.id}\nКлиент: ${o.client}\n${o.items.map(i=>i.name+' — '+i.qty+' '+i.unit+' × '+money(i.price)).join('\n')}\nИТОГО: ${money(o.total)}\nДата: ${o.date}`;if(navigator.clipboard?.writeText){navigator.clipboard.writeText(t).then(()=>alert('Заказ скопирован. Его можно вставить в чат MAX.')).catch(()=>prompt('Скопируй заказ:',t))}else prompt('Скопируй заказ:',t)};
render();
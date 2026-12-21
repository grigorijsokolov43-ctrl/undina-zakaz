const supabaseClient=window.supabase.createClient(window.UNDINA_SUPABASE_URL,window.UNDINA_SUPABASE_KEY);
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(Number(n)||0)+' ₽';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let currentUser=null,store=null,products=[],orders=[],clients=[];
function notice(msg){let el=$('app-notice');if(!el){el=document.createElement('div');el.id='app-notice';el.style='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#172630;color:white;padding:12px 18px;border-radius:12px;z-index:10000;max-width:90%;box-shadow:0 8px 30px #0004';document.body.appendChild(el)}el.textContent=msg;el.style.display='block';setTimeout(()=>el.style.display='none',3500)}
function authScreen(message='Войдите, чтобы открыть панель менеджера'){
 document.querySelector('.app-shell').style.display='none';
 let box=$('auth-screen');if(!box){box=document.createElement('div');box.id='auth-screen';box.style='min-height:100vh;display:grid;place-items:center;padding:20px;background:#101a22;color:#f5f1e9;font-family:Arial,sans-serif';box.innerHTML=`<section style="width:min(420px,100%);background:#192832;padding:28px;border-radius:20px;box-shadow:0 20px 60px #0005"><div style="font-size:12px;letter-spacing:3px;color:#c6a66b">УНДИНА · ЗАКАЗ</div><h1 style="font-size:25px;margin:12px 0">Панель менеджера</h1><p id="auth-message" style="color:#bdc7cc;line-height:1.5"></p><form id="auth-form"><label style="display:block;margin:16px 0 6px">Электронная почта</label><input id="auth-email" type="email" required placeholder="name@example.com" style="box-sizing:border-box;width:100%;padding:13px;border-radius:9px;border:1px solid #52616a;background:#101a22;color:white"><label style="display:block;margin:16px 0 6px">Пароль</label><input id="auth-password" type="password" minlength="6" required placeholder="Не менее 6 символов" style="box-sizing:border-box;width:100%;padding:13px;border-radius:9px;border:1px solid #52616a;background:#101a22;color:white"><button id="auth-submit" style="width:100%;margin-top:20px;padding:14px;border:0;border-radius:9px;background:#c6a66b;color:#18232a;font-weight:bold">Войти</button></form><button id="auth-toggle" style="width:100%;margin-top:12px;padding:12px;border:1px solid #52616a;border-radius:9px;background:transparent;color:#f5f1e9">Создать учётную запись</button><p style="font-size:12px;color:#9eabb1;line-height:1.5;margin-top:18px">Это личная панель. Покупатели не имеют доступа к заказам и контактам.</p></section>`;document.body.appendChild(box)}
 box.style.display='grid';$('auth-message').textContent=message;
 let registering=false;
 $('auth-toggle').onclick=()=>{registering=!registering;$('auth-submit').textContent=registering?'Зарегистрироваться':'Войти';$('auth-toggle').textContent=registering?'У меня уже есть учётная запись':'Создать учётную запись';$('auth-message').textContent=registering?'Создайте учётную запись владельца магазина.':'Войдите, чтобы открыть панель менеджера'};
 $('auth-form').onsubmit=async e=>{e.preventDefault();const email=$('auth-email').value.trim(),password=$('auth-password').value;const btn=$('auth-submit');btn.disabled=true;try{let result=registering?await supabaseClient.auth.signUp({email,password}):await supabaseClient.auth.signInWithPassword({email,password});if(result.error)throw result.error;if(registering&&!result.data.session){$('auth-message').textContent='Учётная запись создана. Проверьте почту и подтвердите адрес, затем войдите.';return}if(result.data.session)await startManager(result.data.session.user)}catch(err){$('auth-message').textContent=err.message||'Не удалось выполнить вход'}finally{btn.disabled=false}};
}
async function startManager(user){
 currentUser=user;
 $('auth-screen')?.remove();
 document.querySelector('.app-shell').style.display='';
 let {data:stores,error}=await supabaseClient.from('stores').select('*').eq('owner_id',user.id).limit(1);
 if(error){authScreen('Не удалось загрузить магазин: '+error.message);return}
 store=stores?.[0]||null;
 if(!store){
  const slug='magazin-'+user.id.replace(/-/g,'').slice(0,12);
  const created=await supabaseClient.from('stores').insert({name:'Мой магазин',slug,owner_id:user.id}).select().single();
  if(created.error){authScreen('Не удалось создать магазин: '+created.error.message);return}
  store=created.data;
 }
 const link='client.html?store='+encodeURIComponent(store.slug);
 const preview=$('client-preview-link');if(preview){preview.href=link;preview.textContent='Открыть витрину клиента ↗'}
 const {data:p,error:pe}=await supabaseClient.from('products').select('*').eq('store_id',store.id).order('created_at',{ascending:false});
 if(pe){notice('Не удалось загрузить товары: '+pe.message);return}products=p||[];
 await loadOrders();await loadCustomers();render();
 if(!window.__orderRefresh)window.__orderRefresh=setInterval(async()=>{if(store){await loadOrders();await loadCustomers();render()}},15000);
}
async function loadCustomers(){
 const {data,error}=await supabaseClient
  .from('customers')
  .select('id,full_name,phone,organization_name,inn,created_at')
  .eq('store_id',store.id)
  .order('created_at',{ascending:false});

 if(error){
  notice('Не удалось загрузить клиентов: '+error.message);
  clients=[];
  return;
 }

 clients=data||[];
}
async function loadOrders(){
 const {data,error}=await supabaseClient.from('orders').select('*, order_items(*)').eq('store_id',store.id).order('created_at',{ascending:false});
 if(error){notice('Не удалось загрузить заказы: '+error.message);return}orders=data||[];
}
function openClient(id){
 const c=clients.find(x=>x.id===id);
 if(!c)return;
 const history=orders.filter(o=>o.customer_phone===c.phone);
 const html=`
 <div style="padding:10px">
  <h2>${esc(c.organization_name||'Организация не указана')}</h2>
  <p><b>Контактное лицо:</b> ${esc(c.full_name)}</p>
  <p><b>Телефон:</b> ${esc(c.phone)}</p>
  <p><b>ИНН:</b> ${esc(c.inn||'Не указан')}</p>
  <hr>
  <h3>История заказов (${history.length})</h3>
  ${history.length?history.map(o=>`
   <div class="simple-card" style="margin:10px 0">
    <b>Заказ №${esc(o.id.slice(0,8))}</b>
    <div>${new Date(o.created_at).toLocaleString('ru-RU')}</div>
    <div>${esc(o.status)}</div>
    <div>${money(o.total)}</div>
   </div>
  `).join(''):'<p>Заказов пока нет</p>'}
 </div>`;
 openModal('Карточка клиента',html,async()=>{});
}
function render(){
 const total=orders.reduce((s,o)=>s+Number(o.total||0),0);
 $('stat-total').textContent=orders.length;$('stat-new').textContent=orders.filter(o=>o.status==='Новый').length;$('stat-sum').textContent=money(total);$('nav-count').textContent=orders.length;
 $('orders-list').innerHTML=orders.length?orders.map(o=>{const items=o.order_items||[];const date=new Date(o.created_at).toLocaleString('ru-RU');return `<article class="order-card"><div class="order-top"><div><div class="order-name">${esc(o.customer_name)}</div><div class="muted">Заказ №${esc(o.id.slice(0,8))} · ${date}</div><div class="muted">${esc(o.customer_phone)}</div></div><span class="status">${esc(o.status)}</span></div><div class="muted">${items.map(i=>esc(i.product_name)+' × '+i.quantity).join(' · ')}</div><div class="order-meta"><b>${money(o.total)}</b><div style="display:flex;gap:8px;flex-wrap:wrap"><select data-status-id="${o.id}" aria-label="Статус заказа" style="max-width:150px;padding:8px;border-radius:8px"><option ${o.status==='Новый'?'selected':''}>Новый</option><option ${o.status==='В работе'?'selected':''}>В работе</option><option ${o.status==='Выполнен'?'selected':''}>Выполнен</option><option ${o.status==='Отменён'?'selected':''}>Отменён</option></select><button class="secondary" onclick="copyOrder('${o.id}')">Копировать для MAX</button></div></div></article>`}).join(''):'<div class="empty"><b>Пока заказов нет</b>Когда клиент оформит заказ по твоей ссылке, он появится здесь.</div>';
$('clients-list').innerHTML=clients.length?clients.map(c=>{
 const count=orders.filter(o=>o.customer_phone===c.phone).length;
return `<div class="simple-card" data-client-id="${c.id}" style="cursor:pointer">
  <div>
   <b>${esc(c.organization_name||'Организация не указана')}</b>
   <div>${esc(c.full_name)}</div>
   <div class="muted">${esc(c.phone)}${c.inn?' · ИНН '+esc(c.inn):''}</div>
  </div>
  <span class="muted">${count} заказов</span>
 </div>`;
}).join(''):'<div class="empty"><b>Клиентов пока нет</b>Они появятся после регистрации покупателей.</div>';
 $('products-list').innerHTML=products.length?products.map(p=>`<article class="product-card"><strong>${esc(p.name)}</strong><div class="muted">${esc(p.unit||'шт.')}</div><div class="price">${money(p.price)}</div><button class="secondary" data-delete-product="${p.id}" style="margin-top:10px">Удалить</button></article>`).join(''):'<div class="empty"><b>Каталог пуст</b>Добавь товары, чтобы клиенты могли оформлять заявки.</div>';
}
function switchView(name){document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));$('view-'+name).classList.remove('hidden');document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.view===name));$('page-title').textContent={orders:'Входящие заказы',clients:'Клиенты',products:'Каталог товаров'}[name];$('header-action').classList.toggle('hidden',name!=='orders')}
document.querySelectorAll('.nav-btn').forEach(b=>b.addEventListener('click',()=>switchView(b.dataset.view)));
const modal=$('modal'),fields=$('modal-fields');
function openModal(title,html,handler){$('modal-title').textContent=title;fields.innerHTML=html;modal.showModal();$('modal-form').onsubmit=async e=>{e.preventDefault();try{await handler(new FormData(e.target));modal.close()}catch(err){notice(err.message||'Ошибка сохранения')}}}
function field(name,label,placeholder='',type='text'){return `<div class="field"><label>${label}</label><input name="${name}" type="${type}" placeholder="${placeholder}" required></div>`}
async function addProduct(){openModal('Новый товар',field('name','Название товара','Например, Филе цыплёнка')+field('unit','Единица измерения','кг')+field('price','Цена за единицу','0','number'),async f=>{const price=Number(f.get('price'));if(!Number.isFinite(price)||price<0)throw new Error('Проверь цену товара');const {data,error}=await supabaseClient.from('products').insert({store_id:store.id,name:f.get('name').trim(),unit:f.get('unit').trim()||'шт.',price,is_active:true}).select().single();if(error)throw error;products.unshift(data);render()})}
$('modal-close').onclick=$('modal-cancel').onclick=()=>modal.close();
$('header-action').onclick=()=>notice('Заказы оформляются клиентами через твою витрину.');
$('clients-list').addEventListener('click',e=>{
 const card=e.target.closest('[data-client-id]');
 if(!card)return;
 openClient(card.dataset.clientId);
});
$('add-client').onclick=()=>notice('Клиенты автоматически появятся после первого заказа.');
$('add-product').onclick=addProduct;
$('products-list').addEventListener('click',async e=>{const b=e.target.closest('[data-delete-product]');if(!b)return;if(!confirm('Удалить товар из каталога?'))return;const {error}=await supabaseClient.from('products').delete().eq('id',b.dataset.deleteProduct).eq('store_id',store.id);if(error){notice(error.message);return}products=products.filter(p=>p.id!==b.dataset.deleteProduct);render()});
$('orders-list').addEventListener('change',async e=>{const s=e.target.closest('[data-status-id]');if(!s)return;const {error}=await supabaseClient.from('orders').update({status:s.value}).eq('id',s.dataset.statusId).eq('store_id',store.id);if(error){notice('Не удалось изменить статус: '+error.message);await loadOrders()}else{const o=orders.find(x=>x.id===s.dataset.statusId);if(o)o.status=s.value;render()}});
window.copyOrder=id=>{const o=orders.find(x=>x.id===id);if(!o)return;const textOrder=`ЗАКАЗ №${o.id.slice(0,8)}\nКлиент: ${o.customer_name}\nТелефон: ${o.customer_phone}\n${(o.order_items||[]).map(i=>i.product_name+' — '+i.quantity+' × '+money(i.price)).join('\n')}\nИТОГО: ${money(o.total)}\nКомментарий: ${o.comment||'нет'}`;if(navigator.clipboard?.writeText)navigator.clipboard.writeText(textOrder).then(()=>notice('Заказ скопирован. Вставь его в чат MAX.')).catch(()=>prompt('Скопируй заказ:',textOrder));else prompt('Скопируй заказ:',textOrder)};
authScreen();
supabaseClient.auth.getSession().then(({data})=>{if(data.session)startManager(data.session.user)});
supabaseClient.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')authScreen()});

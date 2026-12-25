const supabaseClient=window.supabase.createClient(window.UNDINA_SUPABASE_URL,window.UNDINA_SUPABASE_KEY);
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(Number(n)||0);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateFmt=v=>v?new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(v)):'—';
const statusClass=s=>s==='Новый'?'new':s==='В работе'?'work':s==='Выполнен'||s==='Собран'?'done':s==='Отменён'?'cancel':'';
let session=null,context=null,customers=[],legacyCustomers=[],orders=[],products=[],tasks=[],employees=[],orderDraft=[];
function toast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),3000)}
function showAuth(message){$('authScreen').hidden=false;$('appShell').hidden=true;$('authMessage').textContent=message||''}
function showApp(){ $('authScreen').hidden=true;$('appShell').hidden=false; }
function customerName(id,legacyId){const c=customers.find(x=>x.id===id)||legacyCustomers.find(x=>x.id===legacyId);return c?(c.organization_name||c.full_name):'Клиент не указан'}
function customerPhone(id,legacyId){const c=customers.find(x=>x.id===id)||legacyCustomers.find(x=>x.id===legacyId);return c?c.phone||'':'—'}
function mergedCustomers(){return customers.concat(legacyCustomers.map(c=>({id:c.id,organization_name:c.organization_name,contact_name:c.full_name,phone:c.phone,kind:'legacy'})))}
async function boot(user){
 session=(await supabaseClient.auth.getSession()).data.session;
 if(!session){showAuth('');return}
 const {data:ctx,error:ctxError}=await supabaseClient.rpc('crm_get_context');
 if(ctxError||!ctx){showAuth(ctxError?.message||'Нет доступа к CRM.');return}
 context=ctx;showApp();
 const name=ctx.employee.full_name||session.user.email||'Сотрудник';
 $('userName').textContent=name;$('userRole').textContent=({owner:'Владелец',manager:'Торговый представитель',sales:'Торговый представитель'})[ctx.employee.role]||'Сотрудник';
 $('userAvatar').textContent=$('topAvatar').textContent=(name.trim()[0]||'U').toUpperCase();
 $('today').textContent=new Intl.DateTimeFormat('ru-RU',{weekday:'short',day:'numeric',month:'long'}).format(new Date());
 $('clientLink').href='client.html?store='+encodeURIComponent(ctx.store.slug);
 try{await loadData()}catch(err){showAuth('Не удалось загрузить данные CRM: '+err.message)}
}
async function loadData(){
 const sid=context.store.id;
 const results=await Promise.all([
  supabaseClient.from('crm_customers').select('*').eq('store_id',sid).order('created_at',{ascending:false}),
  supabaseClient.from('customers').select('id,full_name,phone,organization_name,inn,store_id,created_at').eq('store_id',sid).order('created_at',{ascending:false}),
  supabaseClient.from('orders').select('id,customer_id,crm_customer_id,customer_name,customer_phone,total,status,source,created_at,comment').eq('store_id',sid).order('created_at',{ascending:false}),
  supabaseClient.from('products').select('id,name,price,unit,is_active').eq('store_id',sid).eq('is_active',true).order('name'),
  supabaseClient.from('crm_tasks').select('*').eq('store_id',sid).order('due_at',{ascending:true}),
  supabaseClient.from('crm_employees').select('id,full_name,role,is_active').eq('store_id',sid)
 ]);
 const labels=['Клиенты CRM','Клиенты кабинета','Заказы','Товары','Задачи','Сотрудники'];
 for(let i=0;i<results.length;i++){if(results[i].error)throw new Error(labels[i]+': '+results[i].error.message)}
 customers=results[0].data||[];legacyCustomers=results[1].data||[];orders=results[2].data||[];products=results[3].data||[];tasks=results[4].data||[];employees=results[5].data||[];
 renderAll();
}
function renderAll(){renderStats();renderRecentOrders();renderClients();renderOrders();renderTasks();renderProducts();fillSelects();$('clientNavCount').textContent=mergedCustomers().length;$('orderNavCount').textContent=orders.filter(o=>o.status==='Новый').length;$('welcomeLine').textContent=context.store.name+' · данные обновлены '+new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'}).format(new Date())}
function renderStats(){
 const start=new Date();start.setDate(1);start.setHours(0,0,0,0);
 const month=orders.filter(o=>new Date(o.created_at)>=start && o.status!=='Отменён');const revenue=month.reduce((s,o)=>s+Number(o.total||0),0);
 $('statRevenue').textContent=money(revenue);$('statOrders').textContent=orders.length;$('statNewOrders').textContent='Новых: '+orders.filter(o=>o.status==='Новый').length;
 $('statClients').textContent=mergedCustomers().length;$('statAverage').textContent=money(month.length?revenue/month.length:0);
}
function renderRecentOrders(){const rows=orders.slice(0,6);$('recentOrders').innerHTML=rows.length?rows.map(o=>'<tr><td><b>#'+esc(o.id.slice(0,8).toUpperCase())+'</b></td><td>'+esc(o.customer_name||customerName(o.crm_customer_id,o.customer_id))+'</td><td>'+dateFmt(o.created_at)+'</td><td><b>'+money(o.total)+'</b></td><td><span class="status-pill '+statusClass(o.status)+'">'+esc(o.status)+'</span></td></tr>').join(''):'<tr><td colspan="5" class="muted">В базе пока нет заказов.</td></tr>';
 const upcoming=tasks.filter(t=>t.status==='open').slice(0,5);$('taskPreview').innerHTML=upcoming.length?upcoming.map(t=>'<div class="task-item"><span class="task-dot"></span><div><b>'+esc(t.title)+'</b><small>'+dateFmt(t.due_at)+' · '+esc(t.priority==='high'?'Высокий приоритет':'Задача')+'</small></div></div>').join(''):'<p class="muted">Активных задач нет.</p>'}
function renderClients(){
 const q=($('clientSearch')?.value||'').toLowerCase();const list=mergedCustomers().filter(c=>[c.organization_name,c.contact_name,c.full_name,c.phone,c.inn].join(' ').toLowerCase().includes(q));
 $('clientCount').textContent=list.length+' клиентов';
 $('clientsTable').innerHTML=list.length?list.map(c=>'<tr><td><b>'+esc(c.organization_name||c.full_name)+'</b></td><td>'+esc(c.contact_name||c.full_name||'—')+'</td><td>'+esc(c.phone||'—')+'</td><td><span class="status-pill">'+(c.kind==='legacy'?'Кабинет':'CRM')+'</span></td><td>'+dateFmt(c.created_at)+'</td><td><div class="row-actions">'+(c.kind==='legacy'?'<span class="muted">Профиль клиента</span>':'<button class="small-btn" data-new-order="'+c.id+'">Новый заказ</button>')+'</div></td></tr>').join(''):'<tr><td colspan="6" class="muted">Клиенты не найдены.</td></tr>';
}
function renderOrders(){
 const q=($('orderSearch')?.value||'').toLowerCase(),f=$('orderStatusFilter')?.value||'';
 const list=orders.filter(o=>(!f||o.status===f)&&[o.id,o.customer_name,o.customer_phone,o.source].join(' ').toLowerCase().includes(q));
 $('orderCount').textContent=list.length+' заказов';
 $('ordersTable').innerHTML=list.length?list.map(o=>'<tr><td><b>#'+esc(o.id.slice(0,8).toUpperCase())+'</b></td><td><b>'+esc(o.customer_name||customerName(o.crm_customer_id,o.customer_id))+'</b><br><small class="muted">'+esc(o.customer_phone||customerPhone(o.crm_customer_id,o.customer_id))+'</small></td><td>'+dateFmt(o.created_at)+'</td><td>'+esc(o.source||'—')+'</td><td><b>'+money(o.total)+'</b></td><td><select class="status-select" data-order-status="'+o.id+'">'+['Новый','В работе','Собран','Выполнен','Отменён'].map(s=>'<option '+(o.status===s?'selected':'')+'>'+s+'</option>').join('')+'</select></td></tr>').join(''):'<tr><td colspan="6" class="muted">Заказов по этому фильтру нет.</td></tr>';
}
function renderTasks(){
 const f=$('taskFilter')?.value||'';const list=tasks.filter(t=>!f||t.status===f);
 $('tasksTable').innerHTML=list.length?list.map(t=>'<div class="task-card"><input type="checkbox" data-task-done="'+t.id+'" '+(t.status==='done'?'checked':'')+'><div class="task-copy"><b>'+esc(t.title)+'</b><small>'+esc(t.description||'Без комментария')+' · '+dateFmt(t.due_at)+'</small></div><span class="status-pill '+(t.priority==='high'?'new':'')+'">'+(t.priority==='high'?'Высокий':'Обычный')+'</span></div>').join(''):'<p class="muted">Задач пока нет.</p>';
}
function renderProducts(){const q=($('productSearch')?.value||'').toLowerCase();const list=products.filter(p=>p.name.toLowerCase().includes(q));$('productCount').textContent=list.length+' товаров';$('productsTable').innerHTML=list.map(p=>'<tr><td><b>'+esc(p.name)+'</b></td><td>'+money(p.price)+'</td><td>'+esc(p.unit||'шт.')+'</td><td><span class="status-pill done">Активен</span></td></tr>').join('')||'<tr><td colspan="4" class="muted">Активных товаров нет.</td></tr>'}
function fillSelects(){
 const opts=customers.map(c=>'<option value="'+c.id+'">'+esc(c.organization_name)+(c.contact_name?' · '+esc(c.contact_name):'')+'</option>').join('');
 $('orderCustomer').innerHTML='<option value="">Выберите клиента</option>'+opts;
 $('taskCustomer').innerHTML='<option value="">Без привязки к клиенту</option>'+opts;
 $('orderProduct').innerHTML='<option value="">Выберите товар</option>'+products.map(p=>'<option value="'+p.id+'">'+esc(p.name)+' · '+money(p.price)+'/'+esc(p.unit||'шт.')+'</option>').join('');
}
function openDialog(id){const d=$(id);if(d)d.showModal()}
function closeDialog(el){const d=el.closest('dialog');if(d)d.close()}
function showView(v){document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id==='view-'+v));document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.view===v));const names={overview:'Обзор',clients:'Клиенты',orders:'Заказы',tasks:'Задачи',products:'Товары',ai:'Ундина AI'};$('crumbName').textContent=names[v]||'Обзор';$('sidebar').classList.remove('open');window.scrollTo({top:0,behavior:'smooth'})}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
document.querySelectorAll('[data-view-link]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.viewLink)));
document.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>openDialog(b.dataset.open)));
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeDialog(b)));
$('mobileMenu').addEventListener('click',()=>$('sidebar').classList.toggle('open'));
$('clientSearch').addEventListener('input',renderClients);$('orderSearch').addEventListener('input',renderOrders);$('orderStatusFilter').addEventListener('change',renderOrders);$('taskFilter').addEventListener('change',renderTasks);$('productSearch').addEventListener('input',renderProducts);
$('clientsTable').addEventListener('click',e=>{const b=e.target.closest('[data-new-order]');if(b){$('orderCustomer').value=b.dataset.newOrder;openDialog('orderDialog')}});
$('ordersTable').addEventListener('change',async e=>{const id=e.target.dataset.orderStatus;if(!id)return;const {error}=await supabaseClient.from('orders').update({status:e.target.value}).eq('id',id);if(error){toast('Не удалось изменить статус: '+error.message);await loadData()}else{toast('Статус заказа обновлён');await loadData()}});
$('tasksTable').addEventListener('change',async e=>{const id=e.target.dataset.taskDone;if(!id)return;const {error}=await supabaseClient.from('crm_tasks').update({status:e.target.checked?'done':'open'}).eq('id',id);if(error){toast('Не удалось обновить задачу: '+error.message);await loadData()}else await loadData()});
$('clientForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);const payload={store_id:context.store.id,organization_name:String(f.get('organization_name')).trim(),contact_name:String(f.get('contact_name')||'').trim(),phone:String(f.get('phone')||'').trim(),inn:String(f.get('inn')||'').trim()||null,notes:String(f.get('notes')||'').trim(),created_by:session.user.id,assigned_to:session.user.id};const {error}=await supabaseClient.from('crm_customers').insert(payload);if(error){toast('Не удалось сохранить клиента: '+error.message);return}e.target.reset();$('clientDialog').close();await loadData();toast('Клиент добавлен в общую базу')});
function renderDraft(){const box=$('orderLines');box.innerHTML=orderDraft.length?orderDraft.map((x,i)=>'<div class="order-line"><span>'+esc(x.name)+' × '+x.quantity+'</span><b>'+money(x.price*x.quantity)+'</b><button type="button" data-remove-line="'+i+'">×</button></div>').join(''):'<p class="muted">Товары пока не добавлены.</p>';$('orderTotal').textContent=money(orderDraft.reduce((s,x)=>s+x.price*x.quantity,0))}
$('addOrderLine').addEventListener('click',()=>{const p=products.find(x=>x.id===$('orderProduct').value),q=Number($('orderQuantity').value);if(!p||!q||q<=0){toast('Выберите товар и укажите количество');return}const old=orderDraft.find(x=>x.id===p.id);if(old)old.quantity+=q;else orderDraft.push({id:p.id,name:p.name,price:Number(p.price),quantity:q});renderDraft();$('orderQuantity').value='1'});
$('orderLines').addEventListener('click',e=>{const b=e.target.closest('[data-remove-line]');if(b){orderDraft.splice(Number(b.dataset.removeLine),1);renderDraft()}});
$('orderForm').addEventListener('submit',async e=>{e.preventDefault();if(!orderDraft.length||!$('orderCustomer').value){toast('Выберите клиента и добавьте товары');return}const items=orderDraft.map(x=>({product_id:x.id,quantity:x.quantity}));const {error}=await supabaseClient.rpc('crm_create_order',{p_customer_id:$('orderCustomer').value,p_items:items,p_comment:$('orderComment').value});if(error){toast('Не удалось создать заказ: '+error.message);return}e.target.reset();orderDraft=[];renderDraft();$('orderDialog').close();await loadData();toast('Заказ создан и добавлен в общую очередь')});
$('taskForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);const due=String(f.get('due_at')||'');const payload={store_id:context.store.id,title:String(f.get('title')).trim(),customer_id:String(f.get('customer_id')||'')||null,due_at:due?new Date(due).toISOString():null,priority:String(f.get('priority')||'normal'),description:String(f.get('description')||''),created_by:session.user.id,assigned_to:session.user.id};const {error}=await supabaseClient.from('crm_tasks').insert(payload);if(error){toast('Не удалось сохранить задачу: '+error.message);return}e.target.reset();$('taskDialog').close();await loadData();toast('Задача сохранена')});
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const b=$('loginButton');b.disabled=true;b.textContent='Входим…';const f=new FormData(e.target);const {data,error}=await supabaseClient.auth.signInWithPassword({email:String(f.get('email')).trim(),password:String(f.get('password'))});b.disabled=false;b.textContent='Войти в CRM';if(error){$('authMessage').textContent=error.message;return}try{await boot(data.user)}catch(err){showAuth(err.message)}});
$('logoutButton').addEventListener('click',async()=>{await supabaseClient.auth.signOut();session=null;context=null;showAuth('Вы вышли из CRM')});
supabaseClient.auth.getSession().then(async({data,error})=>{if(error){showAuth(error.message);return}if(data.session){try{await boot(data.session.user)}catch(e){showAuth(e.message)}}else showAuth('')});
supabaseClient.auth.onAuthStateChange((event,newSession)=>{if(event==='SIGNED_OUT'){session=null;context=null;showAuth('Вы вышли из CRM')}});
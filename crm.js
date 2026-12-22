const clients=[
{name:"Гастроном №1",type:"Ресторан",contact:"Иван Петров",phone:"+7 927 100-20-30",owner:"Григорий Соколов",last:"22 дек",turnover:"184 200 ₽",status:"Активный",key:"active"},
{name:"Брассери",type:"Кафе",contact:"Мария Волкова",phone:"+7 927 210-44-11",owner:"Анна Петрова",last:"18 дек",turnover:"126 800 ₽",status:"Нужен контакт",key:"attention"},
{name:"Волга кейтеринг",type:"Кейтеринг",contact:"Олег Смирнов",phone:"+7 927 310-50-90",owner:"Григорий Соколов",last:"21 дек",turnover:"98 400 ₽",status:"Активный",key:"active"},
{name:"Рыба & Мясо",type:"Ресторан",contact:"Елена Кузнецова",phone:"+7 927 440-13-22",owner:"Анна Петрова",last:"12 дек",turnover:"76 900 ₽",status:"Нужен контакт",key:"attention"},
{name:"Пекарня на Ленина",type:"Пекарня",contact:"Алексей Орлов",phone:"+7 927 555-12-10",owner:"Григорий Соколов",last:"Новый клиент",turnover:"0 ₽",status:"Новый",key:"new"},
{name:"Терраса",type:"Ресторан",contact:"Наталья Белова",phone:"+7 927 601-70-80",owner:"Анна Петрова",last:"20 дек",turnover:"64 300 ₽",status:"Активный",key:"active"}
];
const orders=[
{id:"#UD-1842",client:"Гастроном №1",date:"23.12.2026",owner:"Григорий Соколов",sum:"18 450 ₽",status:"Новый"},
{id:"#UD-1841",client:"Брассери",date:"23.12.2026",owner:"Анна Петрова",sum:"12 800 ₽",status:"Подтверждён"},
{id:"#UD-1840",client:"Волга кейтеринг",date:"22.12.2026",owner:"Григорий Соколов",sum:"34 200 ₽",status:"Собирается"},
{id:"#UD-1839",client:"Терраса",date:"22.12.2026",owner:"Анна Петрова",sum:"8 600 ₽",status:"Отгружен"},
{id:"#UD-1838",client:"Рыба & Мясо",date:"21.12.2026",owner:"Анна Петрова",sum:"16 300 ₽",status:"Подтверждён"}
];
const tasks=[["Позвонить в «Гастроном №1»","Уточнить заказ на пятницу","10:30"],["Напомнить «Брассери»","Согласовать индивидуальные цены","12:00"],["Заехать в «Волга кейтеринг»","Презентация новинок","15:00"],["Связаться с «Рыба & Мясо»","Обсудить снижение частоты заказов","16:30"],["Подготовить предложение для «Пекарни на Ленина»","Первый заказ и ассортимент","17:00"]];
const statusClass=s=>s==="Активный"||s==="Отгружен"?"s-green":s==="Новый"||s==="Нужен контакт"?"s-amber":s==="Собирается"?"s-blue":"s-gray";
function clientRows(list){return list.map(c=>`<tr><td class="client-cell"><b>${c.name}</b><small>${c.type}</small></td><td>${c.contact}<br><span style="color:#9aa49d">${c.phone}</span></td><td>${c.owner}</td><td>${c.last}</td><td><b>${c.turnover}</b></td><td><span class="status ${statusClass(c.status)}">${c.status}</span></td></tr>`).join("")}
function orderRows(list){return list.map(o=>`<tr><td><b>${o.id}</b></td><td>${o.client}</td><td>${o.date}</td><td>${o.owner}</td><td><b>${o.sum}</b></td><td><span class="status ${statusClass(o.status)}">${o.status}</span></td></tr>`).join("")}
document.getElementById("today").textContent=new Intl.DateTimeFormat("ru-RU",{weekday:"short",day:"numeric",month:"long"}).format(new Date());
document.getElementById("recentOrders").innerHTML=orders.slice(0,4).map(o=>`<tr><td><b>${o.id}</b></td><td class="client-cell"><b>${o.client}</b></td><td>${o.owner}</td><td><b>${o.sum}</b></td><td><span class="status ${statusClass(o.status)}">${o.status}</span></td></tr>`).join("");
document.getElementById("clientsTable").innerHTML=clientRows(clients);
document.getElementById("ordersTable").innerHTML=orderRows(orders);
document.getElementById("fullTaskList").innerHTML=tasks.map(t=>`<label class="task-row"><input type="checkbox"><span class="task-check"></span><span class="task-copy"><b>${t[0]}</b><small>${t[1]}</small></span><time>${t[2]}</time></label>`).join("");
const views=["overview","clients","orders","tasks","analytics","ai"],names={overview:"Обзор",clients:"Клиенты",orders:"Заказы",tasks:"Мои задачи",analytics:"Аналитика",ai:"Ундина AI"};
function showView(v){views.forEach(x=>document.getElementById("view-"+x).classList.toggle("active",x===v));document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===v));document.getElementById("crumbName").textContent=names[v];document.getElementById("sidebar").classList.remove("open");window.scrollTo({top:0,behavior:"smooth"})}
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
document.querySelectorAll("[data-view-link]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.viewLink)));
document.getElementById("mobileMenu").addEventListener("click",()=>document.getElementById("sidebar").classList.toggle("open"));
document.getElementById("clientSearch").addEventListener("input",e=>{const q=e.target.value.toLowerCase();document.getElementById("clientsTable").innerHTML=clientRows(clients.filter(c=>(c.name+c.contact+c.phone).toLowerCase().includes(q)))});
document.getElementById("clientFilter").addEventListener("change",e=>{const q=document.getElementById("clientSearch").value.toLowerCase();document.getElementById("clientsTable").innerHTML=clientRows(clients.filter(c=>(e.target.value==="all"||c.key===e.target.value)&&(c.name+c.contact+c.phone).toLowerCase().includes(q)))});
document.getElementById("orderSearch").addEventListener("input",e=>{const q=e.target.value.toLowerCase();document.getElementById("ordersTable").innerHTML=orderRows(orders.filter(o=>(o.id+o.client).toLowerCase().includes(q)))});
document.getElementById("orderFilter").addEventListener("change",e=>document.getElementById("ordersTable").innerHTML=orderRows(orders.filter(o=>e.target.value==="all"||o.status===e.target.value)));
let toastTimer;function toast(s){const el=document.getElementById("toast");el.textContent=s;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600)}
document.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",()=>toast(({ "new-order":"Демо: форма создания заказа будет подключена к CRM.","new-client":"Демо: добавление клиента пока не сохраняет данные.","new-task":"Демо: задача отмечается только в интерфейсе."})[b.dataset.action])));
document.querySelectorAll(".task-row input").forEach(i=>i.addEventListener("change",()=>{if(i.checked){i.closest(".task-row").style.opacity=".45";i.closest(".task-row").querySelector("b").style.textDecoration="line-through"}else{i.closest(".task-row").style.opacity="1";i.closest(".task-row").querySelector("b").style.textDecoration="none"}}));
function answer(q){const s=q.toLowerCase();if(s.includes("вним")||s.includes("позвон")||s.includes("список"))return "В первую очередь свяжись с «Брассери» и «Рыба & Мясо»: у них давно не было заказа. Затем предложи первый заказ «Пекарне на Ленина». У «Брассери» оборот за месяц 126 800 ₽, поэтому лучше начать с уточнения потребности, а не с навязчивой продажи.";
if(s.includes("продаж")||s.includes("анализ")||s.includes("оборот"))return "Оборот отдела за декабрь в демо-данных: 1 284 600 ₽, это на 12,8% выше прошлого месяца. Всего 186 заказов, средний чек 6 906 ₽. Повторные заказы составляют 78%. Рост есть, но 4 клиента требуют внимания.";
if(s.includes("план")||s.includes("сегодня"))return "План на сегодня: 1) 10:30, уточнить заказ у «Гастронома №1». 2) 12:00, согласовать цены с «Брассери». 3) 15:00, показать новинки «Волга кейтеринг». 4) До конца дня связаться с «Рыба & Мясо» и подготовить предложение для нового клиента.";
if(s.includes("товар")||s.includes("предлож"))return "Сначала предложи новинки тем, кто уже регулярно заказывает: «Гастроном №1» и «Волга кейтеринг». Для «Брассери» лучше подготовить персональную подборку по текущему ассортименту и обсудить цены. Конкретные SKU и остатки в демо не подключены, поэтому выдумывать позиции не буду.";
if(s.includes("сотруд"))return "В демо-отчёте: Григорий Соколов — 684 200 ₽ и 92 заказа; Анна Петрова — 600 400 ₽ и 94 заказа. У Григория выше оборот, у Анны немного больше заказов. Для честного сравнения стоит учитывать средний чек, число активных клиентов и рабочие дни.";
return "Могу помочь с анализом продаж, приоритетом звонков, планом дня и сравнением сотрудников. Сейчас я работаю на демонстрационных данных Undina, а не на реальной базе компании. Спроси, например: «Кому пора позвонить?»";}
function addMessage(q,resp){const box=document.getElementById("chatMessages");box.querySelector(".suggestions")?.remove();const user=document.createElement("div");user.className="message user";user.innerHTML='<div class="message-avatar">ГС</div><div><small>Вы · сейчас</small><p></p></div>';user.querySelector("p").textContent=q;box.appendChild(user);const bot=document.createElement("div");bot.className="message assistant";bot.innerHTML='<div class="message-avatar">✳</div><div><small>Ундина AI · демо</small><p></p></div>';bot.querySelector("p").textContent=resp;box.appendChild(bot);box.scrollTop=box.scrollHeight}
function sendPrompt(q){if(!q.trim())return;addMessage(q,answer(q));document.getElementById("chatInput").value=""}
document.getElementById("chatForm").addEventListener("submit",e=>{e.preventDefault();sendPrompt(document.getElementById("chatInput").value)});
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>sendPrompt(b.dataset.prompt)));

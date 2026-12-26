/* Вкладка «Поддержка» в админ-панели */
(() => {
 const section = make("section", "page");
 section.id = "support";
 section.append(make("h2", "", "Сообщения покупателей"), make("div"));
 $("app").insertBefore(section, document.querySelector("#app nav"));
 const list = section.lastElementChild;

 const tab = make("button", "", "Поддержка");
 tab.dataset.page = "support";
 document.querySelector("#app nav").append(tab);

 async function load(message) {
  const {data, error} = await db.functions.invoke("clever-function",
   {body:{action:"chat", initData:tg.initData, ...message}});
  if (error || !data?.messages) { notify("Не удалось загрузить или отправить сообщение."); return false; }
  const chats = {};
  data.messages.forEach(m => (chats[m.telegram_id] ||= []).push(m));
  list.replaceChildren(...Object.entries(chats).reverse().map(([id, messages]) => {
   const card = make("form", "box");
   card.append(make("h3", "", messages.find(m => !m.from_admin)?.name || id));
   messages.forEach(m => card.append(make("p", "", (m.from_admin ? "Вы: " : m.name + ": ") + m.text)));
   const input = make("input");
   input.required = true;
   input.maxLength = 500;
   input.placeholder = "Ваш ответ";
   const send = make("button", "btn", "Ответить");
   card.append(input, send);
   card.onsubmit = async event => {
    event.preventDefault();
    send.disabled = true;
    if (!await load({text:input.value, to:id})) send.disabled = false;
   };
   return card;
  }));
  if (!data.messages.length) list.textContent = "Сообщений пока нет.";
  return true;
 }

 tab.onclick = () => {
  document.querySelectorAll(".page").forEach(s => s.classList.toggle("active", s === section));
  document.querySelectorAll("[data-page]").forEach(b => b.classList.toggle("active", b === tab));
  list.textContent = "Загрузка...";
  load();
 };
})();

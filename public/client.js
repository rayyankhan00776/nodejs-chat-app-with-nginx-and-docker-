const socket = io();
const messages = document.getElementById("messages");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const displayName = document.getElementById("display-name");
const nameModal = document.getElementById("name-modal");
const nameForm = document.getElementById("name-form");
const nameInput = document.getElementById("name-input");

const storedName = localStorage.getItem("socketio-username") || "";
let username = storedName.trim();

function normalizeName(value) {
  return value.trim().replace(/\s+/g, " ").slice(0, 24);
}

function updateStatus(isConnected, text) {
  statusDot.dataset.state = isConnected ? "online" : "offline";
  statusText.textContent = text;
}

function setDisplayName(value) {
  displayName.textContent = value || "Guest";
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat([], {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function scrollToLatest() {
  requestAnimationFrame(() => {
    messages.scrollTop = messages.scrollHeight;
  });
}

function createMessageElement(message, isSystem = false) {
  const item = document.createElement("li");

  if (isSystem) {
    item.className = "message message--system";
    const body = document.createElement("p");
    body.className = "message__body";
    body.textContent = message.text;
    item.appendChild(body);
    return item;
  }

  const isSelf = message.user === username;
  item.className = `message${isSelf ? " message--self" : ""}`;

  const avatar = document.createElement("div");
  avatar.className = "message__avatar";
  avatar.textContent = message.user.charAt(0).toUpperCase();

  const content = document.createElement("div");
  content.className = "message__content";

  const meta = document.createElement("div");
  meta.className = "message__meta";

  const author = document.createElement("span");
  author.className = "message__author";
  author.textContent = isSelf ? `${message.user} (you)` : message.user;

  const time = document.createElement("span");
  time.className = "message__time";
  time.textContent = formatTime(message.createdAt);

  const body = document.createElement("p");
  body.className = "message__body";
  body.textContent = message.text;

  meta.append(author, time);
  content.append(meta, body);

  if (isSelf) {
    item.append(content, avatar);
  } else {
    item.append(avatar, content);
  }

  return item;
}

function appendMessage(message) {
  messages.appendChild(createMessageElement(message, false));
  scrollToLatest();
}

function appendSystemMessage(text) {
  messages.appendChild(createMessageElement({ text }, true));
  scrollToLatest();
}

function openNameDialog() {
  nameModal.hidden = false;
  nameInput.value = username;
  nameInput.focus();
}

function closeNameDialog() {
  nameModal.hidden = true;
}

if (username) {
  setDisplayName(username);
  closeNameDialog();
} else {
  openNameDialog();
}

socket.on("connect", () => {
  updateStatus(true, "Connected");
  if (!username) {
    openNameDialog();
  }
});

socket.on("disconnect", () => {
  updateStatus(false, "Connection lost");
});

socket.on("chat history", (history) => {
  messages.innerHTML = "";

  if (!history.length) {
    appendSystemMessage("No messages yet. Start the conversation.");
    return;
  }

  history.forEach((message) => appendMessage(message));
});

socket.on("chat message", (message) => {
  appendMessage(message);
});

socket.on("chat error", (payload) => {
  appendSystemMessage(payload.message || "Something blocked that message.");
});

nameForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const nextName = normalizeName(nameInput.value);

  if (!nextName) {
    nameInput.focus();
    return;
  }

  username = nextName;
  localStorage.setItem("socketio-username", username);
  setDisplayName(username);
  closeNameDialog();
  messageInput.focus();
});

messageForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = messageInput.value.trim();

  if (!username) {
    openNameDialog();
    return;
  }

  if (!text) {
    return;
  }

  socket.emit("chat message", {
    user: username,
    text,
  });

  messageInput.value = "";
  messageInput.focus();
});
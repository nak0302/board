import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config.js";

const accountEl = document.querySelector("#account");
const bannerEl = document.querySelector("#banner");
const authEl = document.querySelector("#auth");
const composerEl = document.querySelector("#composer");
const postsEl = document.querySelector("#posts");
const listNoteEl = document.querySelector("#list-note");
const loginForm = document.querySelector("#login-form");
const signupForm = document.querySelector("#signup-form");
const postForm = document.querySelector("#post-form");
const tabLogin = document.querySelector("#tab-login");
const tabSignup = document.querySelector("#tab-signup");

const configured =
  SUPABASE_URL.startsWith("https://") && SUPABASE_ANON_KEY.length > 20;

let supabase = null;
let currentUser = null;

function showBanner(message) {
  bannerEl.hidden = !message;
  bannerEl.textContent = message || "";
}

function setFormError(form, message) {
  form.querySelector("[data-error-for]").textContent = message || "";
}

function translateError(message) {
  const text = message || "알 수 없는 오류가 났습니다.";
  if (/invalid login credentials/i.test(text)) {
    return "이메일 또는 비밀번호가 맞지 않습니다.";
  }
  if (/already registered|already been registered/i.test(text)) {
    return "이미 가입된 이메일입니다. 로그인을 눌러 보세요.";
  }
  if (/password/i.test(text) && /6/i.test(text)) {
    return "비밀번호는 6자 이상이어야 합니다.";
  }
  if (/email not confirmed/i.test(text)) {
    return "이메일 확인이 아직 끝나지 않았습니다. 메일함의 링크를 누르거나, Supabase에서 Confirm email을 끄세요.";
  }
  if (/row-level security|permission denied|42501/i.test(text)) {
    return "글을 올릴 권한이 없습니다. 로그인한 뒤 다시 시도하세요.";
  }
  if (/relation .*posts.* does not exist|schema cache/i.test(text)) {
    return "posts 테이블이 없습니다. SQL을 Supabase SQL Editor에 붙여넣고 Run 하세요.";
  }
  return text;
}

function showAuthTab(name) {
  const login = name === "login";
  loginForm.hidden = !login;
  signupForm.hidden = login;
  tabLogin.classList.toggle("is-active", login);
  tabSignup.classList.toggle("is-active", !login);
  tabLogin.setAttribute("aria-selected", String(login));
  tabSignup.setAttribute("aria-selected", String(!login));
}

function renderAccount() {
  accountEl.replaceChildren();
  if (!currentUser) {
    accountEl.textContent = "로그인하지 않음";
    return;
  }

  const email = document.createElement("span");
  email.textContent = currentUser.email || "로그인됨";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ghost";
  button.textContent = "로그아웃";
  button.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) showBanner(translateError(error.message));
  });
  accountEl.append(email, button);
}

function renderPosts(posts) {
  postsEl.replaceChildren();
  if (!posts.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "아직 글이 없습니다.";
    postsEl.append(empty);
    return;
  }

  const dateFormat = new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  for (const post of posts) {
    const article = document.createElement("article");
    article.className = "post";

    const title = document.createElement("h3");
    title.textContent = post.title;

    const meta = document.createElement("p");
    meta.className = "meta";
    const when = post.created_at ? dateFormat.format(new Date(post.created_at)) : "";
    meta.textContent = `${post.author_email || "알 수 없음"} · ${when}`;

    const body = document.createElement("p");
    body.textContent = post.content;

    article.append(title, meta, body);
    postsEl.append(article);
  }
}

async function loadPosts() {
  listNoteEl.textContent = "불러오는 중...";
  const { data, error } = await supabase
    .from("posts")
    .select("id, title, content, author_email, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    listNoteEl.textContent = "";
    renderPosts([]);
    showBanner(translateError(error.message));
    return;
  }

  listNoteEl.textContent = `총 ${data.length}개`;
  renderPosts(data);
}

async function refresh() {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    showBanner(translateError(error.message));
  }
  currentUser = data?.session?.user ?? null;
  const loggedIn = Boolean(currentUser);
  authEl.hidden = loggedIn;
  composerEl.hidden = !loggedIn;
  renderAccount();
  await loadPosts();
}

tabLogin.addEventListener("click", () => showAuthTab("login"));
tabSignup.addEventListener("click", () => showAuthTab("signup"));

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFormError(loginForm, "");
  if (!supabase) {
    setFormError(loginForm, "아직 Supabase에 연결되지 않았습니다.");
    return;
  }
  const form = new FormData(loginForm);
  const button = loginForm.querySelector("button");
  button.disabled = true;
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email")).trim(),
    password: String(form.get("password")),
  });
  button.disabled = false;
  if (error) {
    setFormError(loginForm, translateError(error.message));
    return;
  }
  loginForm.reset();
});

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFormError(signupForm, "");
  if (!supabase) {
    setFormError(signupForm, "아직 Supabase에 연결되지 않았습니다.");
    return;
  }
  const form = new FormData(signupForm);
  const email = String(form.get("email")).trim();
  const password = String(form.get("password"));
  const confirm = String(form.get("confirm"));
  if (password !== confirm) {
    setFormError(signupForm, "비밀번호 확인이 일치하지 않습니다.");
    return;
  }

  const button = signupForm.querySelector("button");
  button.disabled = true;
  const { data, error } = await supabase.auth.signUp({ email, password });
  button.disabled = false;
  if (error) {
    setFormError(signupForm, translateError(error.message));
    return;
  }

  signupForm.reset();
  if (!data.session) {
    showAuthTab("login");
    showBanner("가입되었습니다. 이메일로 온 확인 링크를 누른 뒤 로그인하세요.");
    return;
  }
  showBanner("");
});

postForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFormError(postForm, "");
  const form = new FormData(postForm);
  const title = String(form.get("title")).trim();
  const content = String(form.get("content")).trim();
  if (!title || !content) {
    setFormError(postForm, "제목과 내용을 모두 입력하세요.");
    return;
  }

  const button = postForm.querySelector("button");
  button.disabled = true;
  button.textContent = "올리는 중...";
  const { error } = await supabase.from("posts").insert({ title, content });
  button.disabled = false;
  button.textContent = "올리기";
  if (error) {
    setFormError(postForm, translateError(error.message));
    return;
  }
  postForm.reset();
  await loadPosts();
});

if (!configured) {
  showBanner("Supabase 주소와 키를 아직 넣지 않았습니다. 채팅으로 보내 주시면 연결합니다.");
  authEl.hidden = false;
  listNoteEl.textContent = "연결 후 글이 보입니다.";
  const empty = document.createElement("p");
  empty.className = "empty";
  empty.textContent = "아직 연결 전이라 글을 불러올 수 없습니다.";
  postsEl.append(empty);
} else {
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  supabase.auth.onAuthStateChange(() => {
    refresh();
  });
  refresh();
}

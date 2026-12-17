// Same-origin requests to this app. When the gateway answers 401 (no session, or the session
// ended), sign in again by navigating the whole page to the reserved sign-in route: a script
// request never follows a sign-in redirect to the Console, which would read only as a network
// error. On an anonymous app, a visitor who has not accepted the current visitor Terms gets 403
// with the error code visitor_terms_required: navigate the whole page to its acceptanceUrl.
export async function api(path, init = {}) {
  const response = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  if (response.status === 401) {
    const here = `${location.pathname}${location.search}${location.hash}`;
    location.assign(`/_erh/sign-in/start?return_to=${encodeURIComponent(here)}`);
    return new Promise(() => {});
  }
  if (response.status === 403) {
    const refusal = await response
      .clone()
      .json()
      .catch(() => null);
    if (refusal?.error?.code === 'visitor_terms_required') {
      location.assign(refusal.error.acceptanceUrl);
      return new Promise(() => {});
    }
  }
  return response;
}

const status = document.querySelector('#status');
const signIn = document.querySelector('#sign-in');
const list = document.querySelector('#items');
const form = document.querySelector('#add');

async function refresh() {
  const session = await (await api('/api/session')).json();
  status.textContent = session.signedIn
    ? `Signed in as ${session.caller.displayName ?? session.caller.id}${session.caller.operator ? ' (operator)' : ''}`
    : 'Not signed in';
  // Sign in is offered only to a visitor the app does not know yet.
  signIn.hidden = session.signedIn;
  if (!session.signedIn) return;
  const { items, database } = await (await api('/api/items')).json();
  if (!database) {
    // Nothing can be stored yet: say so instead of an empty list.
    const note = document.createElement('li');
    note.textContent = 'No Database connected — add one on the app’s Database tab.';
    list.replaceChildren(note);
  } else {
    list.replaceChildren(
      ...items.map((item) => {
        const entry = document.createElement('li');
        entry.textContent = item.title;
        return entry;
      }),
    );
  }
  form.hidden = !database || !session.caller.operator;
}

signIn.addEventListener('click', () => {
  location.assign(`/_erh/sign-in/start?return_to=${encodeURIComponent(location.pathname)}`);
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = new FormData(form).get('title');
  const response = await api('/api/items', { method: 'POST', body: JSON.stringify({ title }) });
  if (response.ok) form.reset();
  await refresh();
});
refresh();

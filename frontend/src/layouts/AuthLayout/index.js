export function renderAuthLayout(rootElement, contentElement) {
  rootElement.innerHTML = `<main class="auth-shell" id="auth-content"></main>`;
  rootElement.querySelector('#auth-content').append(contentElement);
}

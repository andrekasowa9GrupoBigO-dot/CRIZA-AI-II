export default function renderRouteView(rootElement, context) {
  const { route, path } = context;
  rootElement.innerHTML = `
    <main class="container p-8">
      <section class="card p-8">
        <p data-technical>Rota activa: ${path}</p>
        <h1 class="mt-4">${route.title}</h1>
        <p class="mt-4">Fundação CRIZA pronta para a próxima fase.</p>
        <nav class="flex gap-4 mt-6" aria-label="Navegação de validação">
          <button class="button" data-route="/dashboard">Dashboard</button>
          <button class="button button-accent" data-route="/settings">Configurações</button>
        </nav>
      </section>
    </main>`;
}

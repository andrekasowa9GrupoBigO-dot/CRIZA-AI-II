import { renderNavigation, applyNavigationState } from '../../components/navigation/Navigation.js';
import { mountGuideAssistant } from '../../components/guide-assistant/GuideAssistant.js';
import { appStore } from '../../stores/application/appStore.js';

export function renderMainLayout(rootElement, router, contentElement) {
  rootElement.innerHTML = `
    <div class="app-shell">
      <div id="app-navigation"></div>
      <main class="app-content" id="app-main-content"></main>
    </div>`;

  const navigation = rootElement.querySelector('#app-navigation');
  renderNavigation(navigation, router, router.currentPath);

  const sidebar = navigation.querySelector('.app-sidebar');
  const shell = rootElement.querySelector('.app-shell');

  const syncLayout = () => {
    applyNavigationState(sidebar);
    shell.classList.toggle('is-collapsed', appStore.getState().sidebarCollapsed);
  };

  syncLayout();
  appStore.subscribe(syncLayout);

  rootElement.querySelector('#app-main-content').append(contentElement);
  mountGuideAssistant(rootElement, router.currentPath);
}

export const routes = Object.freeze({
  '/landing': { title: 'CRIZA AI — Plataforma Médica Inteligente', layout: 'LandingLayout', devPath: '/src/pages/landing/index.js', loader: () => import('../pages/landing/index.js') },
  '/auth': { title: 'Entrar no CRIZA AI', layout: 'AuthLayout', devPath: '/src/pages/auth/index.js', loader: () => import('../pages/auth/index.js') },
  '/login': { title: 'Iniciar sessão', layout: 'AuthLayout', devPath: '/src/pages/auth/index.js', loader: () => import('../pages/auth/index.js') },
  '/register': { title: 'Criar conta', layout: 'AuthLayout', devPath: '/src/pages/auth/index.js', loader: () => import('../pages/auth/index.js') },
  '/': { title: 'Início', layout: 'MainLayout', devPath: '/src/pages/dashboard/index.js', loader: () => import('../pages/dashboard/index.js') },
  '/dashboard': { title: 'Início', layout: 'MainLayout', devPath: '/src/pages/dashboard/index.js', loader: () => import('../pages/dashboard/index.js') },
  '/assistant': { title: 'Assistente CRIZA', layout: 'MainLayout', devPath: '/src/pages/assistant/index.js', loader: () => import('../pages/assistant/index.js') },
  '/agents': { title: 'Agentes especializados', layout: 'MainLayout', devPath: '/src/pages/agents/index.js', loader: () => import('../pages/agents/index.js') },
  '/laboratory': { title: 'Laboratório 3D', layout: 'MainLayout', devPath: '/src/pages/laboratory/index.js', loader: () => import('../pages/laboratory/index.js') },
  '/clinical-cases': { title: 'Casos Clínicos', layout: 'MainLayout', devPath: '/src/pages/clinical-cases/index.js', loader: () => import('../pages/clinical-cases/index.js') },
  '/academy': { title: 'Academia médica', layout: 'MainLayout', devPath: '/src/pages/academy/index.js', loader: () => import('../pages/academy/index.js') },
  '/library': { title: 'Biblioteca', layout: 'MainLayout', devPath: '/src/pages/library/index.js', loader: () => import('../pages/library/index.js') },
  '/progress': { title: 'Meu progresso', layout: 'MainLayout', devPath: '/src/pages/progress/index.js', loader: () => import('../pages/progress/index.js') },
  '/settings': { title: 'Definições da Plataforma', layout: 'MainLayout', devPath: '/src/pages/settings/index.js', loader: () => import('../pages/settings/index.js') },
  '/profile': { title: 'Meu Perfil', layout: 'MainLayout', devPath: '/src/pages/profile/index.js', loader: () => import('../pages/profile/index.js') },
  '/onboarding': { title: 'Personalização do Assistente', layout: 'OnboardingLayout', devPath: '/src/pages/onboarding/index.js', loader: () => import('../pages/onboarding/index.js') },
  '/about': { title: 'Sobre o CRIZA AI', layout: 'MainLayout', devPath: '/src/pages/about/index.js', loader: () => import('../pages/about/index.js') },
});

export const routeAliases = Object.freeze({
  '/history': '/assistant',
  '/research': '/library',
  '/integrations': '/settings',
});

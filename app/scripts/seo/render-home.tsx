import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../../src/i18n/index';
import LandingPage from '../../src/pages/LandingPage';

export async function renderHome() {
  await i18n.changeLanguage('ko');
  return renderToString(<MemoryRouter initialEntries={['/']}><LandingPage /></MemoryRouter>);
}

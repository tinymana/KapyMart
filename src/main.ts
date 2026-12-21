import './styles.css';
import { App } from './app';
import { asset } from './util';

// Backdrop images for the CSS (absolute URLs so they work from any sub-path).
const root = document.documentElement.style;
root.setProperty('--plate-store', `url('${asset('store-plate.jpg')}')`);
root.setProperty('--plate-results', `url('${asset('results-plate.jpg')}')`);
root.setProperty('--plate-checkout', `url('${asset('checkout-plate.jpg')}')`);

const app = new App(document.getElementById('app')!);
void app.start();

import { contractAddress } from './config.js';
import { start } from './app.js';

start(contractAddress, window.ethereum);

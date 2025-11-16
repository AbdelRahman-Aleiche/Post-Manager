import APIServer from "./api-server.js";

import RouteRegister from './router.js';
RouteRegister.add('GET', 'Posts', 'list');

let server = new APIServer();
server.start();
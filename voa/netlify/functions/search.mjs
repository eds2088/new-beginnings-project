import handler from '../../api/search.js';
import { toNetlify } from '../../api/lib/netlify.js';

export default toNetlify(handler);
export const config = { path: '/api/search' };

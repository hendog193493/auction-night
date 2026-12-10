import { expect, it } from 'vitest';
import * as api from './index';

it('the public API imports outside a browser', () => {
  expect(typeof api.createLocalStore).toBe('function');
  expect(typeof api.createPeerTransport).toBe('function');
});

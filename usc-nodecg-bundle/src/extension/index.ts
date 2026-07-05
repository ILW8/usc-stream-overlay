/* eslint-disable global-require */

// This must go first so we can use module aliases!
/* eslint-disable import/first */
// eslint-disable-next-line @typescript-eslint/no-var-requires
require('module-alias').addAlias('@usc-stream-overlay', require('path').join(__dirname, '..'));

import type NodeCG from '@nodecg/types';
import { Configschema } from '@usc-stream-overlay/types/schemas';
import { set } from './util/nodecg';

export = (nodecg: NodeCG.ServerAPI<Configschema>): void => {
  set(nodecg);

  require('./jsonData');
  require('./tosu');
};

const ID = 'trauma-team';
const SOLO = 'trauma-team';
const quickDice = {hideAfterRoll:true, timeBeforeHide:'0', hideFX:'none'};

Hooks.once('diceSoNiceReady', dice => {
  // The physics worker can finish initializing after diceSoNiceReady.
  const pending = dice.queue?.nextAnimation;
  const addItem = pending?.addItem;
  const engines = new WeakSet();
  function preparePlayback() {
    const engine = dice.box?.throwEngine;
    if (!engine?.updateThrowPlayback || engines.has(engine)) return;
    engines.add(engine);
    const playback = engine.updateThrowPlayback;
    engine.updateThrowPlayback = function (steps) {
      const speed = this.speed;
      try {
        this.speed = Math.max(speed, Math.ceil(this.iterationsNeeded * this.framerate / 1.2));
        return playback.call(this, steps);
      } finally {
        this.speed = speed;
      }
    };
  }
  preparePlayback();
  if (!addItem) return;
  pending.addItem = function (item, options) {
    preparePlayback();
    // Skip the 400 ms grouping window for ordinary rolls only.
    return addItem.call(this, item, item.type === 'persistent' ? options : {...options, immediate:true});
  };
});
let resolveDefaults;
export const defaultsReady = new Promise(resolve => { resolveDefaults = resolve; });
Hooks.once('init', () => {
  game.settings.register(ID, 'initialized', {scope:'world',config:false,type:Boolean,default:false});
});
Hooks.once('ready', async () => {
  try {
    if (game.user.isGM && game.modules.has('dice-so-nice') && !game.modules.get('dice-so-nice').active) {
      const modules = {...game.settings.get('core','moduleConfiguration'), 'dice-so-nice':true};
      await game.settings.set('core','moduleConfiguration', modules);
      location.reload();
      return;
    }
    if (game.user.isGM && !game.settings.get(ID, 'initialized')) {
      const response = await fetch(foundry.utils.getRoute('systems/trauma-team/solo/content/world-defaults.json'));
      if (!response.ok) throw new Error('Configuration Trauma Team introuvable');
      for (const [key,value] of Object.entries(await response.json())) {
        if (game.settings.settings.has(`${SOLO}.${key}`)) await game.settings.set(SOLO,key,value);
      }
      await game.settings.set(ID,'initialized',true);
    }
    if (game.modules.get('dice-so-nice')?.active && !game.user.getFlag(ID,'diceInitialized')) {
      const response=await fetch(foundry.utils.getRoute('systems/trauma-team/solo/content/dice-defaults.json'));
      const defaults=await response.json();
      await game.user.setFlag('dice-so-nice','appearance',defaults.appearance);
      await game.user.setFlag('dice-so-nice','settings',{...defaults.settings,...quickDice});
      await game.user.setFlag(ID,'diceInitialized',true);
      await game.dice3d?.update?.();
    } else if (game.modules.get('dice-so-nice')?.active) {
      const settings = game.user.getFlag('dice-so-nice','settings') ?? {};
      if (Object.entries(quickDice).some(([key,value]) => settings[key] !== value)) {
        await game.user.setFlag('dice-so-nice','settings',{...settings,...quickDice});
      }
    }
  } catch(error) {
    console.error('Trauma Team initialization',error);
    ui.notifications.error(error.message);
  } finally { resolveDefaults(); }
});

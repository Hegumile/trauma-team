const ID = 'trauma-team';
const SOLO = 'trauma-team';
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
      await game.user.setFlag('dice-so-nice','settings',defaults.settings);
      await game.user.setFlag(ID,'diceInitialized',true);
      await game.dice3d?.update?.();
    }
  } catch(error) {
    console.error('Trauma Team initialization',error);
    ui.notifications.error(error.message);
  } finally { resolveDefaults(); }
});

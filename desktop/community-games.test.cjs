const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const gameCard = fs.readFileSync(path.join(root, 'comunidade', 'comunidade.html'), 'utf8');
const gameMenu = fs.readFileSync(path.join(root, 'comunidade', 'jogo', 'xadrez', 'xadrez.js'), 'utf8');
const gameStyles = fs.readFileSync(path.join(root, 'comunidade', 'jogo', 'games-theme.css'), 'utf8');
const communityScript = fs.readFileSync(path.join(root, 'comunidade', 'comunidade.js'), 'utf8');
const profile = fs.readFileSync(path.join(root, 'base', 'perfil', 'profile.js'), 'utf8');
const gameTranslations = ['pt-br', 'en', 'es'].map(language =>
    fs.readFileSync(path.join(root, 'base', 'lang', `${language}.json`), 'utf8')
);
const gameModule = fs.readFileSync(
    path.join(root, 'comunidade', 'jogo', 'brumas-rpg', 'brumas-rpg.js'),
    'utf8'
);
const pbMobileModule = fs.readFileSync(
    path.join(root, 'comunidade', 'jogo', 'pbmobile', 'pbmobile.js'),
    'utf8'
);

test('BrumasRPG is listed as a third-party community game and opens from its card', () => {
    assert.match(gameCard, /data-game="brumas-rpg"[\s\S]*game_brumas_rpg_title[\s\S]*game_brumas_rpg_third_party/);
    assert.match(gameCard, /yt3\.ggpht\.com\/iV9JgMliK3S1twCWq0xTUZT1EvQtXSBWCKni-ozCRkfpsT1OS0p-Z7ARhQpI15K5ySthqDNCTg=s48/);
    assert.match(gameMenu, /this\.dataset\.game === 'brumas-rpg'[\s\S]*window\.BrumasRPGGame\?\.open\(\)/);
    assert.match(gameTranslations[0], /"game_brumas_rpg_third_party": "Jogo de terceiros · BrumasRPG"/);
    assert.match(gameTranslations[1], /"game_brumas_rpg_third_party": "Third-party game · BrumasRPG"/);
    assert.match(gameTranslations[2], /"game_brumas_rpg_third_party": "Juego de terceros · BrumasRPG"/);
});

test('BrumasRPG opens in a browser tab or Android external browser', () => {
    const browserCalls = [];
    const browserWindow = {
        open: (...args) => browserCalls.push(args)
    };
    vm.runInNewContext(gameModule, { window: browserWindow });
    browserWindow.BrumasRPGGame.open();
    assert.equal(browserCalls[0][0], 'https://brumasrpg.com.br/');
    assert.equal(browserCalls[0][1], '_blank');
    assert.equal(browserCalls[0][2], 'noopener,noreferrer');

    const androidCalls = [];
    const androidWindow = {
        universidadeLivreMobile: {},
        location: { assign: url => androidCalls.push(url) },
        open: () => assert.fail('Android navigation should be handled by Capacitor')
    };
    vm.runInNewContext(gameModule, { window: androidWindow });
    androidWindow.BrumasRPGGame.open();
    assert.deepEqual(androidCalls, ['https://brumasrpg.com.br/']);
});

test('PBMobile opens from the games room in a browser tab or Android external browser', () => {
    assert.match(gameCard, /data-game="pbmobile"[\s\S]*game_pbmobile_title[\s\S]*game_pbmobile_third_party/);
    assert.match(gameCard, /external-content\.duckduckgo\.com\/ip3\/pbmobile\.app\.ico/);
    assert.match(gameMenu, /this\.dataset\.game === 'pbmobile'[\s\S]*window\.PBMobileGame\?\.open\(\)/);
    assert.match(gameCard, /<script src="jogo\/pbmobile\/pbmobile\.js"><\/script>/);
    assert.match(gameTranslations[0], /"game_pbmobile_third_party": "Jogo de terceiros · PBMobile"/);
    assert.match(gameTranslations[1], /"game_pbmobile_third_party": "Third-party game · PBMobile"/);
    assert.match(gameTranslations[2], /"game_pbmobile_third_party": "Juego de terceros · PBMobile"/);

    const browserCalls = [];
    const browserWindow = { open: (...args) => browserCalls.push(args) };
    vm.runInNewContext(pbMobileModule, { window: browserWindow });
    browserWindow.PBMobileGame.open();
    assert.deepEqual(browserCalls, [['https://pbmobile.ch/', '_blank', 'noopener,noreferrer']]);

    const androidCalls = [];
    const androidWindow = {
        universidadeLivreMobile: {},
        location: { assign: url => androidCalls.push(url) },
        open: () => assert.fail('Android navigation should be handled by Capacitor')
    };
    vm.runInNewContext(pbMobileModule, { window: androidWindow });
    androidWindow.PBMobileGame.open();
    assert.deepEqual(androidCalls, ['https://pbmobile.ch/']);
});

test('BrumasRPG and PBMobile award daily points and matching Livre Coins', () => {
    assert.match(communityScript, /function claimDailyLivreGameBonus\(gameId, amount, pointsAmount = 0\)/);
    assert.match(communityScript, /points: \(Number\(wallet\.points\) \|\| 0\) \+ pointsReward/);
    assert.match(gameMenu, /claimDailyGameBonus\('brumas-rpg', 250, 250\)/);
    assert.match(gameMenu, /claimDailyGameBonus\('pbmobile', 235, 235\)/);
    assert.match(gameMenu, /t\('game_brumas_rpg_reward'\)/);
    assert.match(gameMenu, /t\('game_pbmobile_reward'\)/);
    assert.match(gameTranslations[0], /"game_brumas_rpg_reward": "Você recebeu 250 pontos e 250 Livre Coins/);
    assert.match(gameTranslations[0], /"game_pbmobile_reward": "Você recebeu 235 pontos e 235 Livre Coins/);
    assert.match(gameTranslations[1], /"game_brumas_rpg_reward": "You received 250 points and 250 Livre Coins/);
    assert.match(gameTranslations[1], /"game_pbmobile_reward": "You received 235 points and 235 Livre Coins/);
    assert.match(gameTranslations[2], /"game_brumas_rpg_reward": "Hoy recibiste 250 puntos y 250 Livre Coins/);
    assert.match(gameTranslations[2], /"game_pbmobile_reward": "Hoy recibiste 235 puntos y 235 Livre Coins/);
});

test('Buteco Fighting is removed from the games room and profile', () => {
    for (const source of [gameCard, gameMenu, gameStyles, profile, ...gameTranslations]) {
        assert.doesNotMatch(source, /buteco-fighting|ButecoFighting|BUTECO_FIGHTING|game_buteco_fighting/i);
    }
    assert.doesNotMatch(gameCard, /game_third_party/);
    assert.equal(fs.existsSync(path.join(root, 'comunidade', 'jogo', 'buteco-fighting', 'buteco-fighting.js')), false);
    assert.equal(fs.existsSync(path.join(root, 'comunidade', 'jogo', 'buteco-fighting', 'logo.png')), false);
});

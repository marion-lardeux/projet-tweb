const bcrypt = require('bcrypt');
(async () => {
    for (const cost of [10, 11, 12, 13, 14]) {
        const t0 = process.hrtime.bigint();
        await bcrypt.hash('mot-de-passe-fictif', cost);
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        console.log(`coût ${cost} : ${ms.toFixed(0)} ms`);
    }
})();

(() => {
  class AssetLoader {
    constructor() {
      this.images = new Map();
      this.failures = new Set();
      this.loaded = true;
    }

    async preload(entries = []) {
      await Promise.all(entries.map(async ({ key, url }) => {
        try {
          const image = await this.loadImage(url);
          this.images.set(key, image);
        } catch {
          this.failures.add(key);
        }
      }));
      this.loaded = true;
      return this;
    }

    loadImage(url) {
      return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = url;
      });
    }

    get(key) {
      return this.images.get(key) || null;
    }

    has(key) {
      return this.images.has(key);
    }
  }

  const loader = new AssetLoader();

  globalThis.HV_ASSETS = Object.freeze({
    loader,
    get(key) {
      return loader.get(key);
    },
    drawFallback(ctx, key, x, y, size, state = "idle") {
      const hash = [...key].reduce((sum, char) => sum + char.charCodeAt(0), 0);
      const hue = hash % 360;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = `hsl(${hue} 65% 52%)`;
      ctx.strokeStyle = state === "hit" ? "#ffffff" : "#e7e2cf";
      ctx.lineWidth = Math.max(2, size * .08);
      ctx.beginPath();
      ctx.arc(0, 0, size * .48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#11151d";
      ctx.beginPath();
      ctx.arc(-size * .16, -size * .08, size * .07, 0, Math.PI * 2);
      ctx.arc(size * .16, -size * .08, size * .07, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
})();

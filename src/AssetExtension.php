<?php
namespace Falvarez\Blog;

use Twig\Extension\AbstractExtension;
use Twig\TwigFunction;

/**
 * Resuelve la ruta pública (con hash) de un CSS/JS a partir de assets-manifest.json,
 * generado por bin/build-assets.mjs.
 */
class AssetExtension extends AbstractExtension
{
    private string $manifestPath;
    private array $manifest = [];
    private ?int $manifestMtime = null;

    public function __construct(string $projectDir)
    {
        $this->manifestPath = $projectDir . '/assets-manifest.json';
    }

    public function getName(): string
    {
        return 'falvarez/asset';
    }

    /**
     * {@inheritdoc}
     */
    public function getFunctions(): array
    {
        return [
            new TwigFunction('asset_url', [$this, 'assetUrl']),
        ];
    }

    public function assetUrl(string $asset): string
    {
        $manifest = $this->loadManifest();

        if (! isset($manifest[$asset])) {
            throw new \RuntimeException(sprintf('El asset "%s" no está en %s', $asset, $this->manifestPath));
        }

        return $manifest[$asset];
    }

    private function loadManifest(): array
    {
        clearstatcache(true, $this->manifestPath);
        $mtime = @filemtime($this->manifestPath);

        if ($mtime === false) {
            throw new \RuntimeException(sprintf('No existe %s: ejecuta "make assets"', $this->manifestPath));
        }

        // Se relee si cambia (sculpin generate --watch es un proceso de larga duración)
        if ($mtime !== $this->manifestMtime) {
            $this->manifest = json_decode(file_get_contents($this->manifestPath), true, flags: JSON_THROW_ON_ERROR);
            $this->manifestMtime = $mtime;
        }

        return $this->manifest;
    }
}

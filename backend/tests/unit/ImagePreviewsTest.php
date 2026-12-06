<?php

use App\Libraries\ImagePreviews;
use CodeIgniter\Test\CIUnitTestCase;

/**
 * @internal
 */
final class ImagePreviewsTest extends CIUnitTestCase
{
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = sys_get_temp_dir() . '/image-previews-' . bin2hex(random_bytes(6));
        mkdir($this->root . '/uploads/gallery', 0777, true);
        mkdir($this->root . '/uploads/events', 0777, true);
        mkdir($this->root . '/elsewhere', 0777, true);
    }

    protected function tearDown(): void
    {
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($this->root, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::CHILD_FIRST
        );
        foreach ($it as $file) {
            $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
        }
        rmdir($this->root);
        parent::tearDown();
    }

    private function touch(string $relative): string
    {
        $path = $this->root . '/' . $relative;
        file_put_contents($path, 'x');

        return $path;
    }

    private function validWebp(): string
    {
        return 'data:image/webp;base64,' . base64_encode('abc');
    }

    public function testValidWebpPlaceholder(): void
    {
        $this->assertNull(ImagePreviews::validatePlaceholder($this->validWebp()));
    }

    public function testValidJpegPlaceholder(): void
    {
        $this->assertNull(ImagePreviews::validatePlaceholder('data:image/jpeg;base64,' . base64_encode('abc')));
    }

    public function testRejectsPngPrefix(): void
    {
        $this->assertSame(
            'Anteprima non valida.',
            ImagePreviews::validatePlaceholder('data:image/png;base64,' . base64_encode('abc'))
        );
    }

    public function testRejectsBrokenBase64(): void
    {
        $this->assertNotNull(ImagePreviews::validatePlaceholder('data:image/webp;base64,@@@'));
    }

    public function testRejectsEmptyPayload(): void
    {
        $this->assertNotNull(ImagePreviews::validatePlaceholder('data:image/webp;base64,'));
    }

    public function testRejectsTooLong(): void
    {
        $value = 'data:image/webp;base64,' . str_repeat('A', 25600);

        $this->assertNotNull(ImagePreviews::validatePlaceholder($value));
    }

    public function testAcceptsNearMaxLength(): void
    {
        $value = 'data:image/webp;base64,' . str_repeat('A', 25576);

        $this->assertSame(25599, strlen($value));
        $this->assertNull(ImagePreviews::validatePlaceholder($value));
    }

    public function testPlaceholderKeptWhenNothingSent(): void
    {
        $this->assertSame(
            ['error' => null, 'set' => false, 'value' => null],
            ImagePreviews::placeholderForSave(null, false)
        );
    }

    public function testPlaceholderClearedWhenImageReplacedWithoutOne(): void
    {
        $this->assertSame(
            ['error' => null, 'set' => true, 'value' => null],
            ImagePreviews::placeholderForSave('', true)
        );
    }

    public function testPlaceholderSavedWhenValid(): void
    {
        $result = ImagePreviews::placeholderForSave($this->validWebp(), true);

        $this->assertNull($result['error']);
        $this->assertTrue($result['set']);
        $this->assertSame($this->validWebp(), $result['value']);
    }

    public function testPlaceholderErrorWhenInvalid(): void
    {
        $result = ImagePreviews::placeholderForSave('data:image/png;base64,QQ==', false);

        $this->assertSame('Anteprima non valida.', $result['error']);
        $this->assertFalse($result['set']);
    }

    public function testDeleteGalleryFilesRemovesBoth(): void
    {
        $original = $this->touch('uploads/a.webp');
        $thumb    = $this->touch('uploads/gallery/t.webp');

        ImagePreviews::deleteGalleryFiles(
            ['url' => '/uploads/a.webp', 'thumbUrl' => '/uploads/gallery/t.webp'],
            $this->root . '/'
        );

        $this->assertFileDoesNotExist($original);
        $this->assertFileDoesNotExist($thumb);
    }

    public function testDeleteGalleryFilesWithoutThumb(): void
    {
        $original = $this->touch('uploads/a.webp');

        ImagePreviews::deleteGalleryFiles(['url' => '/uploads/a.webp', 'thumbUrl' => null], $this->root . '/');

        $this->assertFileDoesNotExist($original);
    }

    public function testDeleteGalleryFilesIgnoresPathsOutsideDirs(): void
    {
        $escaped  = $this->touch('x.webp');
        $events   = $this->touch('uploads/events/t.webp');
        $other    = $this->touch('elsewhere/t.webp');
        $nested   = $this->touch('uploads/gallery/n.webp');

        ImagePreviews::deleteGalleryFiles(
            ['url' => '/uploads/../x.webp', 'thumbUrl' => '/uploads/events/t.webp'],
            $this->root . '/'
        );
        ImagePreviews::deleteGalleryFiles(
            ['url' => '/uploads/gallery/n.webp', 'thumbUrl' => '/elsewhere/t.webp'],
            $this->root . '/'
        );
        ImagePreviews::deleteGalleryFiles(
            ['url' => null, 'thumbUrl' => '/uploads/gallery/../../x.webp'],
            $this->root . '/'
        );

        $this->assertFileExists($escaped);
        $this->assertFileExists($events);
        $this->assertFileExists($other);
        $this->assertFileExists($nested, 'url deve stare direttamente in /uploads/');
    }

    public function testDeleteGalleryFilesIgnoresMissingFiles(): void
    {
        ImagePreviews::deleteGalleryFiles(
            ['url' => '/uploads/missing.webp', 'thumbUrl' => '/uploads/gallery/missing.webp'],
            $this->root . '/'
        );

        $this->assertTrue(true);
    }
}

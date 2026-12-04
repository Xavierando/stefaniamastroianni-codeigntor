<?php

use App\Libraries\EventGallery;
use CodeIgniter\Test\CIUnitTestCase;

/**
 * @internal
 */
final class EventGalleryTest extends CIUnitTestCase
{
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = sys_get_temp_dir() . '/event-gallery-' . bin2hex(random_bytes(6));
        mkdir($this->root . '/uploads/events/gallery', 0777, true);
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

    public function testCanAddImageUpToLimit(): void
    {
        $this->assertTrue(EventGallery::canAddImage(29));
        $this->assertFalse(EventGallery::canAddImage(30));
    }

    public function testNextSortOrderStartsAtZero(): void
    {
        $this->assertSame(0, EventGallery::nextSortOrder([]));
    }

    public function testNextSortOrderFollowsMax(): void
    {
        $rows = [['sort_order' => 0], ['sort_order' => 4], ['sort_order' => '2']];

        $this->assertSame(5, EventGallery::nextSortOrder($rows));
    }

    public function testValidateOrderAcceptsPermutation(): void
    {
        $this->assertNull(EventGallery::validateOrder([3, 5, 9], [9, 3, 5]));
    }

    public function testValidateOrderAcceptsNumericStrings(): void
    {
        $this->assertNull(EventGallery::validateOrder(['3', '5'], ['5', 3]));
    }

    public function testValidateOrderRejectsMissing(): void
    {
        $this->assertNotNull(EventGallery::validateOrder([3, 5, 9], [9, 3]));
    }

    public function testValidateOrderRejectsExtra(): void
    {
        $this->assertNotNull(EventGallery::validateOrder([3, 5], [3, 5, 7]));
    }

    public function testValidateOrderRejectsDuplicates(): void
    {
        $this->assertNotNull(EventGallery::validateOrder([3, 5], [3, 3]));
    }

    public function testValidateOrderRejectsNonNumeric(): void
    {
        $this->assertNotNull(EventGallery::validateOrder([3, 5], [3, 'abc']));
        $this->assertNotNull(EventGallery::validateOrder([3, 5], [3, [5]]));
    }

    public function testToPublicSortsAndMaps(): void
    {
        $rows = [
            ['id' => '2', 'url' => '/uploads/events/gallery/b.webp', 'thumb_url' => '/uploads/events/gallery/b_t.webp', 'alt' => '', 'sort_order' => '1'],
            ['id' => '7', 'url' => '/uploads/events/gallery/a.webp', 'thumb_url' => '/uploads/events/gallery/a_t.webp', 'alt' => 'Cerchio', 'sort_order' => '0'],
        ];

        $this->assertSame([
            ['id' => 7, 'url' => '/uploads/events/gallery/a.webp', 'thumbUrl' => '/uploads/events/gallery/a_t.webp', 'alt' => 'Cerchio'],
            ['id' => 2, 'url' => '/uploads/events/gallery/b.webp', 'thumbUrl' => '/uploads/events/gallery/b_t.webp', 'alt' => null],
        ], EventGallery::toPublic($rows));
    }

    public function testDeleteFilesRemovesBothFiles(): void
    {
        $big   = $this->touch('uploads/events/gallery/a.webp');
        $thumb = $this->touch('uploads/events/gallery/a_t.webp');

        EventGallery::deleteFiles([
            ['url' => '/uploads/events/gallery/a.webp', 'thumb_url' => '/uploads/events/gallery/a_t.webp'],
        ], $this->root);

        $this->assertFileDoesNotExist($big);
        $this->assertFileDoesNotExist($thumb);
    }

    public function testDeleteFilesIgnoresPathsOutsideGalleryDir(): void
    {
        $cover  = $this->touch('uploads/events/cover.webp');
        $secret = $this->touch('secret.txt');

        EventGallery::deleteFiles([
            ['url' => '/uploads/events/cover.webp', 'thumb_url' => '/uploads/events/gallery/../../../secret.txt'],
        ], $this->root);

        $this->assertFileExists($cover);
        $this->assertFileExists($secret);
    }

    public function testDeleteFilesToleratesMissingFiles(): void
    {
        EventGallery::deleteFiles([
            ['url' => '/uploads/events/gallery/missing.webp', 'thumb_url' => null],
        ], $this->root);

        $this->assertTrue(true);
    }
}

package org.arkansasbeyblade.rankings;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import com.sun.net.httpserver.HttpServer;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class SiteStoreTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    private HttpServer server;
    private int status = 200;
    private byte[] body;

    @Before
    public void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", x -> {
            x.sendResponseHeaders(status, body.length);
            x.getResponseBody().write(body);
            x.close();
        });
        server.start();
    }

    @After
    public void stopServer() {
        server.stop(0);
    }

    private SiteStore store() {
        return new SiteStore(new File(tmp.getRoot(), "site"), path -> {
            if (path.equals("index.html")) return new ByteArrayInputStream("bundled".getBytes());
            if (path.equals("data/rankings.json")) return new ByteArrayInputStream(rankings("bundled").getBytes());
            throw new FileNotFoundException(path);
        }, "http://127.0.0.1:" + server.getAddress().getPort() + "/main.zip");
    }

    private static String rankings(String date) {
        return "{\"schema\":\"arkansas-beyblade-ranking\",\"generated_at\":\"" + date + "\"}";
    }

    private static byte[] zip(String... pathsAndText) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(out)) {
            for (int i = 0; i < pathsAndText.length; i += 2) {
                z.putNextEntry(new ZipEntry("Repo-main/" + pathsAndText[i]));
                z.write(pathsAndText[i + 1].getBytes());
            }
        }
        return out.toByteArray();
    }

    private static String read(SiteStore s, String path) throws IOException {
        try (InputStream in = s.open(path)) {
            return new String(in.readAllBytes());
        }
    }

    @Test
    public void showsBundledCopyBeforeFirstDownload() throws IOException {
        assertEquals("bundled", read(store(), "index.html"));
        assertEquals("bundled", store().generatedAt());
    }

    @Test
    public void refreshReplacesTheCopyAndSurvivesRestart() throws IOException {
        SiteStore s = store();
        body = zip("index.html", "one", "data/rankings.json", rankings("1"), "assets/app.js", "js",
                "android/build.sh", "skip", "downloads/BeybladeRanks.apk", "skip", "README.md", "skip", ".nojekyll", "");
        assertTrue(s.refresh());
        assertEquals("one", read(s, "index.html"));
        assertFalse("same files again", s.refresh());
        assertThrows(IOException.class, () -> s.open("README.md"));
        assertThrows(IOException.class, () -> s.open("downloads/BeybladeRanks.apk"));

        body = zip("index.html", "one", "data/rankings.json", rankings("2"));
        assertTrue(s.refresh());
        assertEquals("2", s.generatedAt());
        assertEquals("2", store().generatedAt());
        assertThrows(IOException.class, () -> s.open("android/build.sh"));
        assertEquals("old copies are removed", 1, new File(tmp.getRoot(), "site").list().length);
    }

    @Test
    public void badDownloadsKeepTheOldCopy() throws IOException {
        SiteStore s = store();
        body = zip("index.html", "good", "data/rankings.json", rankings("good"));
        s.refresh();
        byte[] good = body;

        byte[][] bad = {
            zip("index.html", "x"),
            zip("index.html", "x", "data/rankings.json", "{\"cut off"),
            zip("index.html", "x", "data/rankings.json", "{\"schema\":\"other\"}"),
            "not a zip".getBytes(),
            java.util.Arrays.copyOf(good, 40),
        };
        for (byte[] b : bad) {
            body = b;
            assertThrows(IOException.class, s::refresh);
        }
        body = good;
        status = 503;
        assertThrows(IOException.class, s::refresh);
        assertEquals("good", s.generatedAt());
        assertEquals("good", read(s, "index.html"));
    }

    @Test
    public void rejectsPathsOutsideTheSite() {
        assertThrows(IOException.class, () -> store().open("../secret"));
        assertThrows(IOException.class, () -> store().open("/etc/hosts"));
    }
}

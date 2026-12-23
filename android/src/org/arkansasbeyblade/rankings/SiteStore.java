package org.arkansasbeyblade.rankings;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Map;
import java.util.TreeMap;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Keeps the newest copy of the rankings website (pages and data) on the phone.
 *
 * GitHub serves the whole repository as one zip, so a refresh is a single download and the
 * pages always match the data. A download only replaces the saved copy once it is complete
 * and holds a readable rankings file.
 */
final class SiteStore {
    static final String INDEX = "index.html";
    static final String RANKINGS = "data/rankings.json";

    private static final String DIR_PREFIX = "site-";
    private static final int TIMEOUT_MS = 20_000;
    private static final int MAX_BYTES = 50 * 1024 * 1024;

    /** The copy of the site that ships inside the app, used until the first download. */
    interface Bundled {
        InputStream open(String path) throws IOException;
    }

    private final File root;
    private final Bundled bundled;
    private final String zipUrl;
    private volatile File current;

    SiteStore(File root, Bundled bundled, String zipUrl) {
        this.root = root;
        this.bundled = bundled;
        this.zipUrl = zipUrl;
        this.current = newestSaved();
    }

    /** Opens one file of the site. Throws IOException if the site has no such file. */
    InputStream open(String path) throws IOException {
        if (!isSafe(path)) throw new IOException("Bad path: " + path);
        File dir = current;
        return dir == null ? bundled.open(path) : new FileInputStream(new File(dir, path));
    }

    /** When the shown rankings were published, as written by the Windows app, or null. */
    String generatedAt() {
        try (InputStream in = open(RANKINGS)) {
            String at = parseRankings(readAll(in, MAX_BYTES)).optString("generated_at");
            return at.isEmpty() ? null : at;
        } catch (IOException e) {
            return null;
        }
    }

    /** Downloads the site. Returns true if it differs from the copy being shown. */
    synchronized boolean refresh() throws IOException {
        Map<String, byte[]> files = download();
        if (!files.containsKey(INDEX) || !files.containsKey(RANKINGS)) {
            throw new IOException("The download is missing the rankings");
        }
        parseRankings(files.get(RANKINGS));
        if (matchesCurrent(files)) return false;
        save(files);
        return true;
    }

    private Map<String, byte[]> download() throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(zipUrl).openConnection();
        c.setConnectTimeout(TIMEOUT_MS);
        c.setReadTimeout(TIMEOUT_MS);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        try {
            int code = c.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) throw new IOException("GitHub answered " + code);
            try (InputStream in = c.getInputStream()) {
                return unzip(in);
            }
        } finally {
            c.disconnect();
        }
    }

    /** Reads the site files from a GitHub zip, whose entries all sit in one top folder. */
    private static Map<String, byte[]> unzip(InputStream in) throws IOException {
        Map<String, byte[]> files = new TreeMap<>();
        int left = MAX_BYTES;
        ZipInputStream zip = new ZipInputStream(in);
        for (ZipEntry e = zip.getNextEntry(); e != null; e = zip.getNextEntry()) {
            String path = e.getName().substring(e.getName().indexOf('/') + 1);
            if (e.isDirectory() || !isSiteFile(path)) continue;
            byte[] data = readAll(zip, left);
            left -= data.length;
            files.put(path, data);
        }
        return files;
    }

    /** Everything in the repository except hidden files, documents, and this app's source and APK. */
    private static boolean isSiteFile(String path) {
        return isSafe(path) && !path.startsWith(".") && !path.endsWith(".md")
                && !path.startsWith("android/") && !path.startsWith("downloads/");
    }

    private static boolean isSafe(String path) {
        return !path.isEmpty() && !path.startsWith("/") && !path.contains("\\")
                && !Arrays.asList(path.split("/")).contains("..");
    }

    private boolean matchesCurrent(Map<String, byte[]> files) {
        for (Map.Entry<String, byte[]> f : files.entrySet()) {
            try (InputStream in = open(f.getKey())) {
                if (!Arrays.equals(readAll(in, MAX_BYTES), f.getValue())) return false;
            } catch (IOException e) {
                return false;
            }
        }
        return true;
    }

    private void save(Map<String, byte[]> files) throws IOException {
        long number = current == null ? 1 : numberOf(current) + 1;
        File dir = new File(root, DIR_PREFIX + number);
        File partial = new File(root, "partial");
        deleteTree(partial);
        for (Map.Entry<String, byte[]> f : files.entrySet()) {
            File out = new File(partial, f.getKey());
            File parent = out.getParentFile();
            if (!parent.isDirectory() && !parent.mkdirs()) throw new IOException("Can't create " + parent);
            try (FileOutputStream o = new FileOutputStream(out)) {
                o.write(f.getValue());
                o.getFD().sync();
            }
        }
        if (!partial.renameTo(dir)) throw new IOException("Can't save the download");
        File old = current;
        current = dir;
        if (old != null) deleteTree(old);
    }

    private File newestSaved() {
        File newest = null;
        File[] dirs = root.listFiles();
        if (dirs == null) return null;
        for (File d : dirs) {
            if (numberOf(d) > (newest == null ? 0 : numberOf(newest))) newest = d;
        }
        return newest;
    }

    private static long numberOf(File dir) {
        String name = dir.getName();
        if (!name.startsWith(DIR_PREFIX)) return 0;
        try {
            return Long.parseLong(name.substring(DIR_PREFIX.length()));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static JSONObject parseRankings(byte[] json) throws IOException {
        try {
            JSONObject o = new JSONObject(new String(json, StandardCharsets.UTF_8));
            if (!"arkansas-beyblade-ranking".equals(o.optString("schema"))) {
                throw new IOException("Not a rankings file");
            }
            return o;
        } catch (JSONException e) {
            throw new IOException("The rankings file is damaged", e);
        }
    }

    private static byte[] readAll(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16 * 1024];
        for (int n = in.read(buf); n != -1; n = in.read(buf)) {
            if (out.size() + n > limit) throw new IOException("The download is too big");
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    private static void deleteTree(File f) {
        File[] children = f.listFiles();
        if (children != null) for (File c : children) deleteTree(c);
        f.delete();
    }
}

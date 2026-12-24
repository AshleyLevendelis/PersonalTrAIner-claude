package uk.co.personaltrainerapp.wear;
/** The same screens at the watch's largest text setting. */
public class QaScreensLargeTextTest extends QaScreensTest { @Override protected void size() { org.robolectric.RuntimeEnvironment.setFontScale(1.24f); suffix = "largest-text"; } }

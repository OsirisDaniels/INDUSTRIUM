import importlib.util,pathlib,tempfile,unittest,xml.etree.ElementTree as ET
P=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("package_config",P/"android/package-config.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class PackagingTest(unittest.TestCase):
    def test_version(self):
        code,name=m.version_from_html((P/"engine/index.html").read_text())
        self.assertEqual((code,name),(61,"0.61.0"))
        self.assertEqual(m.version_from_html("Build 0.61 <span>Build 0.61</span>"),(61,"0.61.0"))
        for bad in ("Build 0.60","Build 0.59 Build 0.60","Build 0.35 Build 0.35","Build 1.0 Build 1.0"):
            with self.assertRaises(ValueError):m.version_from_html(bad)
    def test_separate_packages(self):
        with tempfile.TemporaryDirectory() as tmp:
            for mode,package,label in [("release",m.RELEASE_PACKAGE,"INDUSTRIUM"),("preview",m.PREVIEW_PACKAGE,"INDUSTRIUM Preview"),("android",m.ANDROID_PACKAGE,"INDUSTRIUM Android")]:
                p=pathlib.Path(tmp)/f"{mode}.xml"
                m.build_manifest(P/"android/AndroidManifest.xml",p,61,"0.61.0",mode)
                root=ET.parse(p).getroot()
                self.assertEqual(root.get("package"),package)
                self.assertEqual(root.get(m.A+"versionCode"),"61")
                app=root.find("application");self.assertEqual(app.get(m.A+"label"),label)
                self.assertEqual(app.find("activity").get(m.A+"name"),m.ACTIVITY)
                self.assertEqual(app.get(m.A+"allowBackup"),"false")
                self.assertEqual(app.get(m.A+"usesCleartextTraffic"),"false")
                self.assertFalse(root.findall("uses-permission"))
                self.assertEqual(root.find("uses-sdk").get(m.A+"minSdkVersion"),"24")
    def test_signer_and_version_gate(self):
        wrong="1"*64
        m.accept_key("release",m.ORIGINAL_CERT);m.accept_key("preview",wrong);m.accept_key("android",m.ANDROID_CERT)
        for mode,digest in [("release",wrong),("preview",m.ORIGINAL_CERT),("release","abc"),("android",wrong),("android",m.ORIGINAL_CERT),("release",m.ANDROID_CERT),("preview",m.ANDROID_CERT)]:
            with self.assertRaises(ValueError):m.accept_key(mode,digest)
        m.check_prior(60,35);m.check_prior(60,59);m.check_prior(62,61,m.FIRST_ANDROID_CODE)
        for prior in (35,60,62):
            with self.assertRaises(ValueError):m.check_prior(62,prior,m.FIRST_ANDROID_CODE)
        for previous in [34,60,61]:
            with self.assertRaises(ValueError):m.check_prior(60,previous)
        report=f"Verified using v2 scheme (APK Signature Scheme v2): true\nVerified using v3 scheme (APK Signature Scheme v3): true\nNumber of signers: 1\nSigner #1 certificate SHA-256 digest: {m.ORIGINAL_CERT}\n"
        self.assertEqual(m.signature_from_report(report),m.ORIGINAL_CERT)
        for bad in (report.replace("signers: 1","signers: 2"),report.replace("v3): true","v3): false"),"Verifies"):
            with self.assertRaises(ValueError):m.signature_from_report(bad)
        self.assertEqual(m.package_from_badging("package: name='nz.industrium.preview' versionCode='60' versionName='0.60.0' platformBuildVersionCode='35'"),(m.PREVIEW_PACKAGE,60,"0.60.0"))

if __name__=="__main__":unittest.main()

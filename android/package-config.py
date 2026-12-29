#!/usr/bin/env python3
"""Build-time Android package/version/signature guard. No private key data is read."""
import argparse
import pathlib
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

ANDROID = "http://schemas.android.com/apk/res/android"
A = "{" + ANDROID + "}"
RELEASE_PACKAGE = "nz.industrium.game"
PREVIEW_PACKAGE = "nz.industrium.preview"
ACTIVITY = "nz.industrium.game.GameActivity"
# Public certificate fingerprint from the exact delivered original APK.
ORIGINAL_CERT = "c719caa8a2fea35749d1ec340ce66d33eddd6d8cc523fb5f8e289dd4f5cdd862"
MIN_ORIGINAL_CODE = 35
ET.register_namespace("android", ANDROID)

def version_from_html(html):
    # Header and start menu must agree. Current alpha series uses major 0.
    versions = re.findall(r"\bBuild\s+(\d+)\.(\d+)\b", html)
    if len(versions) < 2 or len(set(versions)) != 1:
        raise ValueError("Game build labels are missing or inconsistent")
    major, minor = versions[0]
    code = int(minor)
    if major != "0" or str(code) != minor or not MIN_ORIGINAL_CODE < code <= 2147483647:
        raise ValueError("Expected a newer numbered Build 0.N")
    return code, f"0.{code}.0"

def build_manifest(template, out, code, name, mode):
    tree = ET.parse(template)
    root = tree.getroot()
    # Application ID and Activity Java class are intentionally distinct for preview.
    root.set("package", PREVIEW_PACKAGE if mode == "preview" else RELEASE_PACKAGE)
    root.set(A+"versionCode", str(code))
    root.set(A+"versionName", name)
    app = root.find("application")
    app.set(A+"label", "INDUSTRIUM Preview" if mode == "preview" else "INDUSTRIUM")
    app.find("activity").set(A+"name", ACTIVITY)
    if root.findall("uses-permission") or root.findall("uses-permission-sdk-23"):
        raise ValueError("Offline package must not request permissions")
    tree.write(out, encoding="utf-8", xml_declaration=True)

def signature_from_report(report):
    if not re.search(r"^Number of signers:\s+1\s*$", report, re.M):
        raise ValueError("Expected exactly one APK signer")
    for scheme in ("v2", "v3"):
        if not re.search(rf"^Verified using {scheme} scheme .*:\s+true\s*$", report, re.M):
            raise ValueError(f"APK signature scheme {scheme} did not verify")
    match = re.search(r"^Signer #1 certificate SHA-256 digest:\s*([0-9a-fA-F]{64})\s*$", report, re.M)
    if not match:
        raise ValueError("Missing signer certificate SHA-256")
    return match.group(1).lower()

def package_from_badging(report):
    match = re.search(r"^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'", report, re.M)
    if not match:
        raise ValueError("APK package/version metadata missing")
    return match[1], int(match[2]), match[3]

def accept_key(mode, fingerprint):
    if not re.fullmatch(r"[0-9a-f]{64}", fingerprint):
        raise ValueError("Missing valid public certificate fingerprint")
    if mode == "release" and fingerprint != ORIGINAL_CERT:
        raise ValueError("Signing certificate does not match original INDUSTRIUM release")
    if mode == "preview" and fingerprint == ORIGINAL_CERT:
        raise ValueError("Preview must use a separate disposable signing identity, not the original release certificate")

def run(args):
    return subprocess.check_output([str(x) for x in args], text=True)

def inspect_apk(tools, apk, expected_package, expected_cert):
    signer = signature_from_report(run([tools/"apksigner", "verify", "--verbose", "--print-certs", apk]))
    if signer != expected_cert:
        raise ValueError("APK signing certificate differs from the required identity")
    info = run([tools/"aapt2", "dump", "badging", apk])
    package, code, name = package_from_badging(info)
    if package != expected_package:
        raise ValueError("APK application ID differs from expected package")
    label = "INDUSTRIUM Preview" if expected_package == PREVIEW_PACKAGE else "INDUSTRIUM"
    if f"application-label:'{label}'" not in info:
        raise ValueError("APK launcher label differs from expected app identity")
    if re.search(r"^uses-permission", info, re.M):
        raise ValueError("Offline APK unexpectedly requests permissions")
    if f"launchable-activity: name='{ACTIVITY}'" not in info:
        raise ValueError("APK launchable Activity differs from expected class")
    return code, name

def check_prior(code, prior_code):
    if prior_code < MIN_ORIGINAL_CODE or prior_code >= code:
        raise ValueError("Candidate APK versionCode must exceed the previous release")

def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="command", required=True)
    v = sub.add_parser("manifest")
    v.add_argument("index"); v.add_argument("template"); v.add_argument("out"); v.add_argument("mode", choices=("release","preview"))
    key = sub.add_parser("key"); key.add_argument("mode", choices=("release","preview")); key.add_argument("fingerprint")
    prior = sub.add_parser("previous")
    prior.add_argument("tools", type=pathlib.Path); prior.add_argument("apk", type=pathlib.Path); prior.add_argument("candidate_code", type=int)
    verify = sub.add_parser("verify")
    verify.add_argument("tools", type=pathlib.Path); verify.add_argument("apk", type=pathlib.Path); verify.add_argument("mode", choices=("release","preview"))
    verify.add_argument("fingerprint"); verify.add_argument("code", type=int); verify.add_argument("name")
    args = ap.parse_args()
    if args.command == "manifest":
        code, name = version_from_html(pathlib.Path(args.index).read_text(encoding="utf-8"))
        build_manifest(args.template, args.out, code, name, args.mode)
        print(code, name)
    elif args.command == "key":
        accept_key(args.mode, args.fingerprint)
    elif args.command == "previous":
        code, name = inspect_apk(args.tools, args.apk, RELEASE_PACKAGE, ORIGINAL_CERT)
        check_prior(args.candidate_code, code)
        print(f"Verified previously signed release version {name} (code {code})")
    else:
        accept_key(args.mode, args.fingerprint)
        package = PREVIEW_PACKAGE if args.mode == "preview" else RELEASE_PACKAGE
        code, name = inspect_apk(args.tools,args.apk,package,args.fingerprint)
        if (code,name) != (args.code,args.name):
            raise ValueError("APK version does not match game build")
        print(f"Verified {args.mode} package {package}, version {name} (code {code}), v2/v3 signature, signer SHA-256 {args.fingerprint}")

if __name__ == "__main__":
    try:
        main()
    except (ValueError, ET.ParseError, OSError, subprocess.CalledProcessError) as e:
        print(f"Android package verification failed: {e}", file=sys.stderr)
        sys.exit(1)

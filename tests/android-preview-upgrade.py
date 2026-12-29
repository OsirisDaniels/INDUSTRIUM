"""Real, disposable emulator upgrade through the WebView's own main menu."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PACKAGE="nz.industrium.preview"
ACTIVITY=PACKAGE+"/nz.industrium.game.GameActivity"
DUMP="/sdcard/industrium-upgrade-ui.xml"

def adb(*args):
    return subprocess.check_output(["adb", *args],text=True,timeout=60)
def dump():
    try:
        adb("shell","uiautomator","dump",DUMP)
        return ET.fromstring(adb("shell","cat",DUMP))
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired,ET.ParseError):
        return None
def label(node):
    return (node.get("text","")+" "+node.get("content-desc","")).strip()
def matching(root,text,enabled=False):
    return [n for n in root.iter("node") if text.casefold() in label(n).casefold() and (not enabled or n.get("enabled")=="true")]
def wait_for(text,check=lambda r:True,enabled=False,seconds=65):
    deadline=time.monotonic()+seconds
    last=None
    while time.monotonic()<deadline:
        last=dump()
        if last is not None and matching(last,text,enabled) and check(last):
            return last
        time.sleep(1)
    labels=[] if last is None else [label(n) for n in last.iter("node") if label(n)]
    raise AssertionError(f"Expected visible {text!r}; last labels: {labels}")
def tap(text,root=None):
    root=root if root is not None else wait_for(text,enabled=True)
    parents={child:parent for parent in root.iter() for child in parent}
    matches=matching(root,text,enabled=True)
    assert matches,f"No enabled node for {text}"
    matches.sort(key=lambda n:(label(n).casefold()!=text.casefold(),len(label(n))))
    node=matches[0]
    for _ in range(6):
        if node.get("clickable")=="true":break
        parent=parents.get(node)
        if parent is None or parent.tag!="node":break
        node=parent
    bounds=re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]",node.get("bounds",""))
    assert bounds,"Missing touch bounds for "+text
    x0,y0,x1,y1=map(int,bounds.groups());assert x1>x0 and y1>y0,"Empty touch bounds"
    adb("shell","input","tap",str((x0+x1)//2),str((y0+y1)//2))
def seed_of(root):
    for n in root.iter("node"):
        m=re.search(r"\bSeed\s+(\d+)\b",label(n))
        if m:return m[1]
    return None
def check_version(code):
    assert re.search(r"\bversionCode="+str(code)+r"\b",adb("shell","dumpsys","package",PACKAGE)), "Wrong installed versionCode"
def launch():
    print(adb("shell","am","start","-W","-n",ACTIVITY),flush=True)
def visible_continue(build,seed=None):
    return wait_for("Continue factory",check=lambda root: bool(matching(root,build)) and (seed is None or seed_of(root)==seed),enabled=seed is not None)

def original_absent():
    result=subprocess.run(["adb","shell","pm","path","nz.industrium.game"],capture_output=True,text=True,timeout=30)
    assert result.returncode in (0,1) and not result.stdout.strip(),"Original app must never be present in the disposable preview emulator"
def main(previous,current):
    original_absent()
    print(adb("install",previous),flush=True);check_version(59);launch()
    previous_menu=visible_continue("Build 0.59")
    assert matching(previous_menu,"New game",enabled=True)
    assert matching(previous_menu,"No saved factory yet"),"Preview must begin isolated and empty"
    tap("New game",previous_menu)
    tap("Create planet",wait_for("Create planet",enabled=True))
    # New world saves immediately. Reopen the actual in-game menu to read
    # the durable save card, rather than accessing private WebView data.
    tap("Open game menu",wait_for("Open game menu",enabled=True))
    created=wait_for("Continue factory",check=lambda root: seed_of(root) is not None,enabled=True)
    seed=seed_of(created);assert seed
    print("Created disposable preview factory seed",seed,flush=True)
    adb("shell","am","force-stop",PACKAGE);launch();visible_continue("Build 0.59",seed)
    adb("shell","am","force-stop",PACKAGE)
    print(adb("install","-r",current),flush=True);check_version(60);launch()
    updated=visible_continue("Build 0.60",seed)
    assert matching(updated,"Career",enabled=False),"Factory career metadata not visible"
    tap("Continue factory",updated)
    tap("Open game menu",wait_for("Open game menu",enabled=True))
    visible_continue("Build 0.60",seed)
    original_absent()
    print("ANDROID PREVIEW UPGRADE PASS: same-signer version 59→60, disposable factory seed preserved, Continue reopened, original application ID untouched. This is not the original release APK/signing or a Samsung installation test.",flush=True)

if __name__=="__main__":main(sys.argv[1],sys.argv[2])

#!/usr/bin/env python3
"""Assemble l'extension : muse-firefox.zip et muse-chrome.zip. À relancer après toute modification de noyau.js, panneau.js, etc."""
import json, pathlib, zipfile, sys
ICI = pathlib.Path(__file__).parent; RAC = ICI.parent; VERSION = '1.0.0'
COMMUN = ['noyau.js', 'outils.js', 'images.js', 'panneau.js', 'epingler.js', 'epingler.html', 'muse.css', 'icone-128.png', *(f'polices/{n}' for n in ('bricolage.woff2', 'bricolage-ext.woff2', 'newsreader.woff2', 'newsreader-ext.woff2', 'LICENCES.txt'))]
ICONES = {str(n): f'icone-{n}.png' for n in (16, 32, 48, 128)}
BASE = {'manifest_version': 3, 'name': 'MUSE, épingler des images', 'short_name': 'MUSE', 'version': VERSION, 'description': 'Épingle une image avec ta légende, dans ta bibliothèque MUSE.',
  'icons': ICONES, 'action': {'default_title': 'MUSE', 'default_popup': 'options.html', 'default_icon': ICONES}, 'options_ui': {'page': 'options.html', 'open_in_tab': True},
  'permissions': ['contextMenus', 'storage'], 'host_permissions': ['<all_urls>'], 'content_scripts': [{'matches': ['<all_urls>'], 'js': ['page.js'], 'all_frames': True, 'run_at': 'document_idle'}]}
VERSIONS = {
  'chrome': {**BASE, 'minimum_chrome_version': '120', 'background': {'service_worker': 'fond.js'}},
  'firefox': {**BASE, 'background': {'scripts': ['fond.js']}, 'browser_specific_settings': {'gecko': {'id': 'muse@adaloom.studio', 'strict_min_version': '140.0', 'data_collection_permissions': {'required': ['websiteContent']}}}}}
for nom, m in VERSIONS.items():
    with zipfile.ZipFile(ICI / f'muse-{nom}.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        def met(chemin, data): i = zipfile.ZipInfo(chemin, (2027, 1, 2, 12, 0, 0)); i.external_attr = 0o644 << 16; i.compress_type = zipfile.ZIP_DEFLATED; z.writestr(i, data)
        met('manifest.json', json.dumps(m, ensure_ascii=False, indent=1))
        for f in COMMUN: met(f, (RAC / f).read_bytes())
        for f in sorted((ICI / 'src').iterdir()): met(f.name, f.read_bytes())
    print(nom, 'ok')

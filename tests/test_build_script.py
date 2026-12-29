"""tools/build_script.py 的測試：用 tools/script_source.txt 重新產生，要和 data/script.json 一模一樣。
不需要安裝套件：python3 -m unittest discover -s tests -p 'test_*.py'"""
import pathlib, shutil, subprocess, sys, tempfile, unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


class BuildScriptTest(unittest.TestCase):
    def test_regenerates_committed_script_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = pathlib.Path(tmp)
            shutil.copytree(ROOT / 'tools', tmp / 'tools')
            (tmp / 'data').mkdir()
            out = subprocess.run([sys.executable, '-I', str(tmp / 'tools' / 'build_script.py')], capture_output=True, text=True, check=True)
            self.assertNotIn('警告', out.stdout, out.stdout)
            self.assertEqual((tmp / 'data' / 'script.json').read_bytes(), (ROOT / 'data' / 'script.json').read_bytes(),
                             'data/script.json 和 tools/script_source.txt 不一致：改了劇本後請重跑 build_script.py')


if __name__ == '__main__':
    unittest.main()

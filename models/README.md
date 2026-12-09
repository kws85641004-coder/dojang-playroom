# MobileFaceNet model asset

`mobilefacenet.onnx` is a standalone ONNX repackaging of the Qualcomm AI Hub MobileFaceNet universal float ONNX release v0.68.0. The mirror page identifies the underlying implementation as foamliu/MobileFaceNet and provides Apache-2.0 licensing. The full license notice is in `MobileFaceNet-LICENSE.txt`.

Source model page: https://huggingface.co/sangwan001/findly-mobilefacenet

SHA-256: `de7150c674bf0102a5dd35967beec8c69b784051fed4de0ff0b685354dbd5b52`

The model maps aligned 112×112 face crops to 128-dimensional embeddings. The app compares embeddings on the kiosk device. The model benchmark on LFW is not a measure of accuracy for children or this dojo; field thresholds must be checked on the actual tablet before relying on automated matches.

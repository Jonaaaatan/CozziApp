const { withAppBuildGradle } = require('@expo/config-plugins');

const CMAKE_OBJECT_PATH_MAX = '-DCMAKE_OBJECT_PATH_MAX=240';

module.exports = function withWindowsCmakeObjectPathLimit(config) {
  return withAppBuildGradle(config, (config) => {
    const { contents, language } = config.modResults;

    if (language !== 'groovy') {
      throw new Error(
        'The Windows CMake path limit plugin supports Groovy app/build.gradle files only.',
      );
    }

    if (contents.includes(CMAKE_OBJECT_PATH_MAX)) {
      return config;
    }

    const defaultConfig = contents.match(/^([ \t]*)defaultConfig[ \t]*\{[ \t]*$/m);
    if (!defaultConfig) {
      throw new Error('Could not find defaultConfig in android/app/build.gradle.');
    }

    const indentation = defaultConfig[1];
    const replacement = [
      defaultConfig[0],
      `${indentation}    externalNativeBuild {`,
      `${indentation}        cmake {`,
      `${indentation}            if (System.getProperty("os.name").toLowerCase().contains("windows")) {`,
      `${indentation}                arguments "${CMAKE_OBJECT_PATH_MAX}"`,
      `${indentation}            }`,
      `${indentation}        }`,
      `${indentation}    }`,
    ].join('\n');

    config.modResults.contents = contents.replace(defaultConfig[0], replacement);
    return config;
  });
};

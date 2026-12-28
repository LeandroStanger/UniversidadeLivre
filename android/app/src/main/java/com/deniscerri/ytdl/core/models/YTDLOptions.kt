package com.deniscerri.ytdl.core.models

class YTDLOptions {
    private val options: MutableMap<String, MutableList<String>> = LinkedHashMap()

    fun addOption(option: String, argument: String): YTDLOptions {
        options.getOrPut(option) { ArrayList() }.add(argument)
        return this
    }

    fun addOption(option: String, argument: Number): YTDLOptions {
        return addOption(option, argument.toString())
    }

    fun addOption(option: String): YTDLOptions {
        return addOption(option, "")
    }

    fun getArgument(option: String): String? =
        options[option]?.firstOrNull()?.ifEmpty { null }

    fun getArguments(option: String): List<String>? = options[option]

    fun hasOption(option: String): Boolean = options.containsKey(option)

    fun buildOptions(): List<String> = buildList {
        options.forEach { (option, arguments) ->
            arguments.forEach { argument ->
                add(option)
                if (argument.isNotEmpty()) add(argument)
            }
        }
    }
}
